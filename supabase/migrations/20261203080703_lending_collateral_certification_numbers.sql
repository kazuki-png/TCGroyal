BEGIN;
-- Immutable, bounded line snapshots. Existing one-card cases keep empty arrays.
CREATE OR REPLACE FUNCTION public.lending_collateral_valid(items jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; total integer:=0; ids text[]:='{}';
BEGIN
 IF jsonb_typeof(items)<>'array' OR jsonb_array_length(items)>20 THEN RETURN false; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(items) LOOP
  IF jsonb_typeof(item)<>'object' OR NOT item ?& ARRAY['id','name','cardNumber','quantity','grade','condition','source','productId','cardUid']
   OR (SELECT count(*) FROM jsonb_object_keys(item - 'certificationNumbers'))<>9 THEN RETURN false; END IF;
  IF (item->>'id')::uuid IS NULL OR item->>'id'=ANY(ids) THEN RETURN false; END IF;
  ids:=array_append(ids,item->>'id');
  IF jsonb_typeof(item->'name')<>'string' OR length(trim(item->>'name')) NOT BETWEEN 1 AND 100
   OR jsonb_typeof(item->'cardNumber')<>'string' OR length(item->>'cardNumber')>100
   OR jsonb_typeof(item->'grade')<>'string' OR length(item->>'grade')>60
   OR jsonb_typeof(item->'condition')<>'string' OR length(item->>'condition')>300
   OR jsonb_typeof(item->'quantity')<>'number' OR (item->>'quantity')::numeric<>trunc((item->>'quantity')::numeric)
   OR (item->>'quantity')::integer NOT BETWEEN 1 AND 100 THEN RETURN false; END IF;
  IF item ? 'certificationNumbers' THEN
   IF jsonb_typeof(item->'certificationNumbers') <> 'array' THEN RETURN false; END IF;
   IF jsonb_array_length(item->'certificationNumbers') <> (item->>'quantity')::integer THEN RETURN false; END IF;
   IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(item->'certificationNumbers') AS entry(value)
    WHERE jsonb_typeof(value) <> 'string' OR (value #>> '{}') !~ '^[A-Za-z0-9-]{0,40}$'
   ) THEN RETURN false; END IF;
  END IF;
  total:=total+(item->>'quantity')::integer;
  IF item->>'source'='snkrdunk' THEN
   IF jsonb_typeof(item->'productId')<>'string' OR item->>'productId'!~'^[1-9][0-9]{0,8}$' OR item->'cardUid'<>'null'::jsonb THEN RETURN false; END IF;
  ELSIF item->>'source'='catalog' THEN
   IF jsonb_typeof(item->'cardUid')<>'string' OR (item->>'cardUid')::uuid IS NULL OR item->'productId'<>'null'::jsonb THEN RETURN false; END IF;
  ELSIF item->>'source'='manual' THEN
   IF item->'cardUid'<>'null'::jsonb OR item->'productId'<>'null'::jsonb THEN RETURN false; END IF;
  ELSE RETURN false; END IF;
 END LOOP;
 RETURN total<=100;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;
COMMIT;
