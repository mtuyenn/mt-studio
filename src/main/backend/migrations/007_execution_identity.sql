UPDATE jobs SET state=JSON_SET(COALESCE(state,JSON_OBJECT()),'$.run',UUID()) WHERE JSON_EXTRACT(state,'$.run') IS NULL OR JSON_UNQUOTE(JSON_EXTRACT(state,'$.run'))='';
