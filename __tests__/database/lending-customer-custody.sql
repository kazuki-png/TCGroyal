BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE
 customer uuid:='10000000-0000-4000-8000-000000000001';admin uuid:='10000000-0000-4000-8000-000000000002';
 item jsonb:='[{"id":"30000000-0000-4000-8000-000000000001","name":"A","cardNumber":"001","quantity":2,"grade":"PSA10","condition":"","source":"manual","productId":null,"cardUid":null,"certificationNumbers":["12345678","87654321"]}]';
 payload jsonb:='{"inspected":true,"collateralInspection":[{"id":"30000000-0000-4000-8000-000000000001","quantity":2,"checked":true}],"excludedCopies":["30000000-0000-4000-8000-000000000001:1"]}';
 cid uuid; qid uuid; lid uuid; res jsonb; k uuid; i int;
BEGIN
 FOR i IN 1..53 LOOP
  INSERT INTO lending_support_cases(user_id,created_by,source,reason,card_name,collateral_items) VALUES(customer,customer,'app','other','SCOPE',item) RETURNING id INTO cid;
  INSERT INTO lending_quotes(user_id,card_name,market_snapshot,cap_jpy,source,support_case_id) VALUES(customer,'SCOPE','{}',300000,'support',cid) RETURNING id INTO qid;
  INSERT INTO lending_loans(user_id,quote_id,requested_jpy,deposit_method,created_at) VALUES(customer,qid,300000,'mail',now()+i*interval '1 second') RETURNING id INTO lid;
  IF i=1 THEN
   k:=gen_random_uuid();
   BEGIN PERFORM lending_command(customer,lid,'receive_exception',payload,k,1);RAISE EXCEPTION 'customer allowed';EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='forbidden';END;
   BEGIN PERFORM lending_command(admin,lid,'receive_exception',payload||'{"excludedCopies":["bad"]}',k,1);RAISE EXCEPTION 'invalid allowed';EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='excluded_cards_invalid';END;
   res:=lending_command(admin,lid,'receive_exception',payload,k,1);
   ASSERT res->>'status'='return_pending' AND res->'collateral_items'=item;
   ASSERT lending_command(admin,lid,'receive_exception',payload,k,1)=res;
   ASSERT res#>>'{exception_return,retained,0,certificationNumbers,0}'='87654321';
   BEGIN PERFORM lending_command(admin,lid,'return','{"reference":"shipment","allItemsReturned":true}',gen_random_uuid(),2);RAISE EXCEPTION 'invalid';EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='excluded_return_pending';END;
   res:=lending_command(admin,lid,'return_excluded','{"cashOnDelivery":true,"reference":"TRACK001"}',gen_random_uuid(),2);
   ASSERT res->>'status'='received' AND res#>>'{exception_return,reference}'='TRACK001';
   res:=lending_command(admin,lid,'offer','{"amountJpy":200000,"monthlyRateBps":200,"manualValuationJpy":500000,"manualCapJpy":200000,"reason":"remaining copy"}',gen_random_uuid(),3);
   ASSERT res#>'{terms,collateralItems}'=res#>'{exception_return,retained}' AND res#>>'{terms,collateralItems,0,quantity}'='1';
   UPDATE lending_loans SET status='active',principal_jpy=200000,funded_at=now(),interest_start_at=now(),monthly_rate_bps=200,due_at=now()+interval '3 months' WHERE id=lid;
  ELSIF i=2 THEN
   PERFORM lending_command(admin,lid,'receive_exception',payload||'{"excludedCopies":["30000000-0000-4000-8000-000000000001:1","30000000-0000-4000-8000-000000000001:2"]}',gen_random_uuid(),1);
   res:=lending_command(admin,lid,'return_excluded','{"cashOnDelivery":true,"reference":"TRACK002"}',gen_random_uuid(),2);
   ASSERT res->>'status'='returned';
  ELSE UPDATE lending_loans SET status='cancelled' WHERE id=lid;
  END IF;
 END LOOP;
 ASSERT jsonb_array_length(lending_customer_list(admin)->'loans')=0;
 ASSERT jsonb_array_length(lending_customer_cases(admin)->'cases')=0;
 ASSERT (lending_customer_list(customer)->>'outstandingJpy')::int=200000;
 ASSERT jsonb_array_length(lending_customer_list(customer)->'loans')=51;
 ASSERT NOT has_function_privilege('authenticated','public.lending_customer_list(uuid)','EXECUTE');
END $$;
ROLLBACK;
