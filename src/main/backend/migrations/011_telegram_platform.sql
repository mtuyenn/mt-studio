START TRANSACTION;
UPDATE telegram_orders SET brief=JSON_SET(brief,'$.channel',CAST('null' AS JSON)) WHERE status='draft';
UPDATE telegram_customers c JOIN telegram_orders o ON o.id=JSON_UNQUOTE(JSON_EXTRACT(c.conversation,'$.orderId'))
 SET c.conversation=JSON_SET(c.conversation,'$.step','platform') WHERE o.status='draft';
COMMIT;
