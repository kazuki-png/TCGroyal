BEGIN;
SET LOCAL lock_timeout='5s';

-- Keep the original application immutable. A physical copy is addressed by
-- line UUID and one-based position, even when no certificate was provided.
ALTER TABLE public.lending_loans ADD COLUMN exception_return jsonb;
ALTER TABLE public.lending_loans DROP CONSTRAINT lending_bundle_terms;
ALTER TABLE public.lending_loans ADD CONSTRAINT lending_bundle_terms CHECK(
 jsonb_array_length(collateral_items)=0 OR terms IS NULL OR
 terms->'collateralItems' IS NOT DISTINCT FROM coalesce(exception_return->'retained',collateral_items)
);

CREATE FUNCTION public.lending_split_copies(items jsonb, excluded jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE
 line jsonb; pos integer; copy_key text; removed integer:=0; n integer;
 retained jsonb:='[]'; outgoing jsonb:='[]'; certs jsonb; returned_certs jsonb; kept integer;
BEGIN
 IF jsonb_typeof(excluded) IS DISTINCT FROM 'array' OR jsonb_array_length(excluded) NOT BETWEEN 1 AND 100
 THEN RAISE EXCEPTION 'excluded_cards_required'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(items) LOOP
  kept:=0; certs:='[]'; returned_certs:='[]'; n:=(line->>'quantity')::integer;
  FOR pos IN 1..n LOOP
   copy_key:=(line->>'id') || ':' || pos::text;
   IF excluded ? copy_key THEN
    removed:=removed+1;
    returned_certs:=returned_certs||jsonb_build_array(coalesce(line->'certificationNumbers'->>(pos-1),''));
   ELSE
    kept:=kept+1;
    certs:=certs||jsonb_build_array(coalesce(line->'certificationNumbers'->>(pos-1),''));
   END IF;
  END LOOP;
  IF kept>0 THEN
   retained:=retained||jsonb_build_array(line||jsonb_build_object('quantity',kept)||
    CASE WHEN line ? 'certificationNumbers' THEN jsonb_build_object('certificationNumbers',certs) ELSE '{}'::jsonb END);
  END IF;
  IF kept<n THEN
   outgoing:=outgoing||jsonb_build_array(line||jsonb_build_object('quantity',n-kept,'certificationNumbers',returned_certs));
  END IF;
 END LOOP;
 IF removed<>jsonb_array_length(excluded) THEN RAISE EXCEPTION 'excluded_cards_invalid'; END IF;
 RETURN jsonb_build_object('excluded',outgoing,'retained',retained,'copies',excluded);
END $$;
REVOKE ALL ON FUNCTION public.lending_split_copies(jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lending_split_copies(jsonb,jsonb) TO service_role;

-- Extend the existing locked, versioned command so replay, audit and push
-- behavior remain identical. Fail the migration on changed insertion points.
DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.lending_command(uuid,uuid,text,jsonb,uuid,integer)'::regprocedure) INTO definition;
 definition:=replace(definition,$old$ELSIF p_action='receive' AND$old$,$new$ELSIF p_action='receive_exception' AND l.status='submitted' THEN
  IF NOT admin OR p_payload->'inspected' IS DISTINCT FROM 'true'::jsonb
    OR NOT public.lending_collateral_inspected(l.collateral_items,coalesce(p_payload->'collateralInspection','[]'::jsonb))
  THEN RAISE EXCEPTION 'inspection_required'; END IF;
  IF jsonb_array_length(l.collateral_items)>0 THEN
   l.exception_return:=public.lending_split_copies(l.collateral_items,p_payload->'excludedCopies');
  ELSE
   IF p_payload->'excludedCopies' IS DISTINCT FROM '["single:1"]'::jsonb THEN RAISE EXCEPTION 'excluded_cards_required'; END IF;
   l.exception_return:=jsonb_build_object('excluded',jsonb_build_array(jsonb_build_object('name',q.card_name,'quantity',1,'certificationNumbers',jsonb_build_array(coalesce(l.cert_number,'')))),'retained','[]'::jsonb);
  END IF;
  l.collateral_inspection:=coalesce(p_payload->'collateralInspection','[]'::jsonb);
  l.received_at:=now(); l.inspected_at:=now(); l.inspected_by:=p_actor; l.status:='return_pending';
  p_payload:=p_payload||jsonb_build_object('reason','PSA10対象外のカードを着払いで返送します。');
 ELSIF p_action='return_excluded' AND l.status='return_pending' AND l.exception_return IS NOT NULL AND NOT l.exception_return ? 'returnedAt' THEN
  IF NOT admin OR p_payload->'cashOnDelivery' IS DISTINCT FROM 'true'::jsonb OR coalesce(length(trim(p_payload->>'reference')),0) NOT BETWEEN 4 AND 120
  THEN RAISE EXCEPTION 'return_reference_required'; END IF;
  l.exception_return:=l.exception_return||jsonb_build_object('reference',trim(p_payload->>'reference'),'returnedAt',now(),'cashOnDelivery',true);
  l.status:=CASE WHEN jsonb_array_length(l.exception_return->'retained')=0 THEN 'returned' ELSE 'received' END;
  p_payload:=p_payload||jsonb_build_object('reason',CASE WHEN l.status='returned' THEN '対象外カードを着払いで返送しました。' ELSE '対象外カードを着払いで返送し、残りを再査定します。' END);
 ELSIF p_action='receive' AND$new$);
 definition:=replace(definition,$old$'collateralItems',l.collateral_items$old$,$new$'collateralItems',coalesce(l.exception_return->'retained',l.collateral_items)$new$);
 definition:=replace(definition,$old$ELSIF p_action='return' AND l.status='return_pending' THEN$old$,$new$ELSIF p_action='return' AND l.status='return_pending' THEN
  IF l.exception_return IS NOT NULL AND NOT l.exception_return ? 'returnedAt' THEN RAISE EXCEPTION 'excluded_return_pending'; END IF;$new$);
 definition:=replace(definition,'SET received_at=l.received_at','SET exception_return=l.exception_return,received_at=l.received_at');
 IF position('public.lending_split_copies' in definition)=0 OR position('excluded_return_pending' in definition)=0
    OR position('SET exception_return=l.exception_return' in definition)=0
    OR position($check$'collateralItems',coalesce(l.exception_return$check$ in definition)=0
 THEN RAISE EXCEPTION 'Unexpected lending_command definition'; END IF;
 EXECUTE definition;
END $migration$;

-- Personal views never inherit the broader admin dashboard scope. Always
-- include open work plus the latest 50 historical transactions.
CREATE FUNCTION public.lending_customer_list(p_actor uuid) RETURNS jsonb LANGUAGE sql STABLE
SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 WITH mine AS (
   SELECT * FROM public.lending_loans WHERE user_id=p_actor
 ), visible AS (
   SELECT * FROM mine WHERE status NOT IN ('returned','forfeited','rejected','cancelled')
   UNION ALL
   (SELECT * FROM mine WHERE status IN ('returned','forfeited','rejected','cancelled') ORDER BY created_at DESC,id LIMIT 50)
 )
 SELECT jsonb_build_object(
 'outstandingJpy',coalesce((SELECT sum(principal_jpy) FROM mine WHERE status IN ('active','repayment_pending')),0),
 'loanCount',(SELECT count(*) FROM mine),
 'identityVerified',EXISTS(SELECT 1 FROM public.lending_identity_checks WHERE user_id=p_actor AND expires_at>now()),
 'cards',coalesce((SELECT jsonb_agg(jsonb_build_object('public_uid',c.public_uid,'name',c.name,'card_number',c.card_number,'productId',m.product_id))
 FROM public.cards c JOIN public.lending_product_mappings m ON m.card_uid=c.public_uid AND m.active WHERE c.grade='PSA10'),'[]'::jsonb),
 'loans',coalesce((SELECT jsonb_agg(item ORDER BY created_at DESC) FROM (
 SELECT l.created_at,(to_jsonb(l)-'storage_location'-'inspected_by'-'collateral_inspection') || jsonb_build_object(
 'card_name',q.card_name,'card_number',q.card_number,'evaluated_at',now(),
 'due_at',public.lending_bank_deadline(l.due_at),'payoff_jpy',CASE WHEN l.status IN ('active','repayment_pending') THEN l.principal_jpy+public.lending_unpaid_charge(l,now()) ELSE 0 END,
 'ledger',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'amount_jpy',e.amount_jpy,'created_at',e.created_at) ORDER BY e.created_at) FROM public.lending_ledger e WHERE e.loan_id=l.id),'[]'::jsonb),
 'events',coalesce((SELECT jsonb_agg(jsonb_build_object('action',e.action,'to_status',e.to_status,'version',e.version,'created_at',e.created_at,'reason',e.details->>'reason') ORDER BY e.version) FROM public.lending_events e WHERE e.loan_id=l.id),'[]'::jsonb),
 'requests',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at) FROM public.lending_requests r WHERE r.loan_id=l.id),'[]'::jsonb)
 ) AS item FROM visible l JOIN public.lending_quotes q ON q.id=l.quote_id
 ) items),'[]'::jsonb))
$$;

CREATE FUNCTION public.lending_customer_cases(p_actor uuid,p_search text DEFAULT '') RETURNS jsonb LANGUAGE sql STABLE
SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('cases',coalesce((SELECT jsonb_agg(item ORDER BY created_at DESC) FROM (
 SELECT c.created_at,(to_jsonb(c)-'created_by'-'contact_label') || jsonb_build_object(
 'loan_status',l.status,'events',coalesce((SELECT jsonb_agg(to_jsonb(e)-'actor_id' ORDER BY e.version) FROM public.lending_support_events e WHERE e.case_id=c.id),'[]'::jsonb)) item
 FROM public.lending_support_cases c LEFT JOIN public.lending_loans l ON l.id=c.loan_id AND l.user_id=p_actor
 WHERE c.user_id=p_actor AND (p_search='' OR c.reference ILIKE '%'||left(p_search,100)||'%' OR c.card_name ILIKE '%'||left(p_search,100)||'%')
 ORDER BY c.created_at DESC LIMIT 100) x),'[]'::jsonb),
 'total',(SELECT count(*) FROM public.lending_support_cases WHERE user_id=p_actor))
$$;
REVOKE ALL ON FUNCTION public.lending_customer_list(uuid),public.lending_customer_cases(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lending_customer_list(uuid),public.lending_customer_cases(uuid,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
