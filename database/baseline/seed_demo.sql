-- TURQUOISE-BASE-1 synthetic DEVELOPMENT dataset, fresh database only.
-- Derived from tracked seed.sql, not a live database export. No User_Accounts.
-- Use INSTEAD OF database/seed.sql, never in addition; stop on first error.
-- MariaDB 10.4.32 project dataset. First run only; no reset or upsert.
-- Synthetic restaurant data, USD (New York restaurant), local Europe/Istanbul DATETIME.
-- Run in one connection and stop on any error: disconnect/ROLLBACK on failure.
USE restaurant_management_db;
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
START TRANSACTION;

-- I01: customers who order, reserve, or have no purchase history.
INSERT INTO Customers(customer_id,first_name,last_name,phone,email) VALUES
(1001,'Gülşen','Aksoy','+12125550101','gulsen.aksoy@example.test'),
(1002,'Emily','Carter','+19175550102','emily.carter@example.test'),
(1003,'Melike','Karataş','+17185550103','melike.karatas@example.test');
-- I02: additional customers; NULL email is intentionally allowed.
INSERT INTO Customers(customer_id,first_name,last_name,phone,email) VALUES
(1004,'Michael','Brooks','+12125550104','michael.brooks@example.test'),
(1005,'Sarah','Kim','+19175550105',NULL),
(1006,'İsmail','Çakır','+17185550106',NULL);
-- I03: active dining tables.
INSERT INTO Restaurant_Tables(table_id,table_number,capacity) VALUES
(1001,1,4),(1002,2,4),(1003,3,2),(1004,4,6);
-- I04: a table temporarily out of service, not referenced by active commitments.
INSERT INTO Restaurant_Tables(table_id,table_number,capacity,is_active) VALUES (1005,5,2,FALSE);
-- I05: restaurant staff; historical inactive employee retained for reporting.
INSERT INTO Employees(employee_id,employee_code,first_name,last_name,role,email,hired_on,is_active) VALUES
(1001,'EMP-M01','Serpil','Doğan','MANAGER','serpil.dogan@example.test','2023-03-01',TRUE),
(1002,'EMP-W01','Yusuf','Kılıç','WAITER','yusuf.kilic@example.test','2024-05-10',TRUE),
(1003,'EMP-W02','Büşra','Erdem','WAITER','busra.erdem@example.test','2024-07-15',TRUE),
(1004,'EMP-C01','Tolga','Güneş','CASHIER','tolga.gunes@example.test','2024-01-10',TRUE),
(1005,'EMP-K01','Remzi','Usta','CHEF','remzi.usta@example.test','2023-09-01',TRUE),
(1006,'EMP-K02','Cemal','Ateş','CHEF',NULL,'2023-08-01',FALSE);
-- I06: food menu with exact two-decimal prices.
INSERT INTO Menu_Items(menu_item_id,item_code,item_name,category,current_price,image_path) VALUES
(1001,'SOUP-01','Lentil Soup','Soups',9.50,'uploads/menu/gaziantep-basic/mercimek.jpg'),
(1002,'SALAD-01','Shepherd''s Salad','Salads',13.00,'uploads/menu/gaziantep-basic/coban.jpg'),
(1003,'MAIN-01','Adana Kebab','Grills',27.00,NULL),
(1004,'MAIN-02','Chicken Shish','Grills',24.00,'uploads/menu/gaziantep-basic/tavuk.jpg'),
(1005,'MAIN-03','Lahmacun','Pide',15.00,'uploads/menu/gaziantep/lahmacun.jpg'),
(1006,'DESSERT-01','Rice Pudding','Desserts',9.00,'uploads/menu/gaziantep-basic/sutlac.jpg');
-- I07: drinks and an unavailable item that has never been ordered.
INSERT INTO Menu_Items(menu_item_id,item_code,item_name,category,current_price,is_available,image_path) VALUES
(1007,'DRINK-01','Turkish Tea','Drinks',4.00,TRUE,'uploads/menu/gaziantep-basic/tea.jpg'),
(1008,'DRINK-02','Ayran','Drinks',5.00,TRUE,'uploads/menu/gaziantep/ayran.jpg'),
(1009,'DRINK-03','Turkish Coffee','Drinks',6.00,TRUE,'uploads/menu/gaziantep-basic/coffee.jpg'),
(1010,'SPECIAL-01','Cigar Börek','Starters',12.00,FALSE,NULL);

-- Additional synthetic catalog example; no real account data.
INSERT INTO Menu_Items(menu_item_id,item_code,item_name,category,current_price,image_path)
VALUES(1011,'0125','Pistachio Baklava','Desserts',12.50,'uploads/menu/gaziantep/baklava.jpg');

-- I07b: Gaziantep dishes and drinks. Photos are real, attributed Wikimedia Commons images
-- (docs/GAZIANTEP_IMAGE_CREDITS.md); NULL keeps the placeholder.
INSERT INTO Menu_Items(menu_item_id,item_code,item_name,category,current_price,image_path) VALUES
(1012,'SOUP-02','Beyran Soup','Soups',14.00,'uploads/menu/gaziantep/beyran.jpg'),
(1013,'SOUP-03','Ezogelin Soup','Soups',10.00,'uploads/menu/gaziantep-basic/ezogelin.jpg'),
(1014,'SOUP-04','Yuvalama (Antep Yogurt Stew)','Soups',19.00,'uploads/menu/gaziantep/yuvalama.jpg'),
(1015,'SPECIAL-04','İçli Köfte (Stuffed Bulgur Croquettes)','Starters',13.00,'uploads/menu/gaziantep/icli-kofte.jpg'),
(1016,'SPECIAL-05','Stuffed Dried Vegetables (Kuru Dolma)','Starters',15.00,NULL),
(1017,'SPECIAL-06','Hummus','Starters',10.00,'uploads/menu/gaziantep-basic/hummus.jpg'),
(1018,'SPECIAL-07','Spicy Ezme','Starters',8.00,'uploads/menu/gaziantep-basic/ezme.jpg'),
(1019,'MAIN-07','Ali Nazik Kebab','Grills',28.00,'uploads/menu/gaziantep/alinazik.jpg'),
(1020,'MAIN-08','Eggplant Kebab','Grills',26.00,'uploads/menu/gaziantep-basic/patlican.jpg'),
(1021,'DESSERT-04','Katmer (Pistachio & Clotted Cream Pastry)','Desserts',14.00,'uploads/menu/gaziantep/katmer.jpg'),
(1022,'DESSERT-05','Baked Rice Pudding','Desserts',9.00,NULL),
(1023,'DRINK-04','Menengiç Coffee (Terebinth)','Drinks',6.50,'uploads/menu/gaziantep/menengic.jpg'),
(1024,'DRINK-05','Bottled Water','Drinks',2.50,'uploads/menu/gaziantep-basic/water.jpg'),
(1025,'DRINK-06','Cola','Drinks',3.50,NULL),
(1026,'DRINK-07','Turkish Soda (Gazoz)','Drinks',3.50,NULL),
(1027,'DRINK-08','Sparkling Mineral Water','Drinks',3.50,NULL),
(1028,'DRINK-09','Homemade Lemonade','Drinks',5.50,'uploads/menu/gaziantep-basic/lemonade.jpg'),
(1029,'DRINK-10','Şalgam (Fermented Turnip Juice)','Drinks',4.50,NULL);

-- I07c: Turkish product names (item_name stays the English name).
UPDATE Menu_Items SET item_name_tr = CASE item_code
  WHEN 'SOUP-01' THEN 'Mercimek Çorbası'
  WHEN 'SALAD-01' THEN 'Çoban Salata'
  WHEN 'MAIN-01' THEN 'Adana Kebab'
  WHEN 'MAIN-02' THEN 'Tavuk Şiş'
  WHEN 'MAIN-03' THEN 'Lahmacun'
  WHEN 'DESSERT-01' THEN 'Sütlaç'
  WHEN 'DRINK-01' THEN 'Çay'
  WHEN 'DRINK-02' THEN 'Ayran'
  WHEN 'DRINK-03' THEN 'Türk Kahvesi'
  WHEN 'SPECIAL-01' THEN 'Sigara Böreği'
  WHEN '0125' THEN 'Fıstıklı Baklava'
  WHEN 'SOUP-02' THEN 'Beyran Çorbası'
  WHEN 'SOUP-03' THEN 'Ezogelin Çorbası'
  WHEN 'SOUP-04' THEN 'Antep Yuvalaması'
  WHEN 'SPECIAL-04' THEN 'İçli Köfte'
  WHEN 'SPECIAL-05' THEN 'Antep Usulü Kuru Dolma'
  WHEN 'SPECIAL-06' THEN 'Humus'
  WHEN 'SPECIAL-07' THEN 'Acılı Ezme'
  WHEN 'MAIN-07' THEN 'Alinazik Kebabı'
  WHEN 'MAIN-08' THEN 'Patlıcan Kebabı'
  WHEN 'DESSERT-04' THEN 'Antep Katmeri'
  WHEN 'DESSERT-05' THEN 'Fırın Sütlaç'
  WHEN 'DRINK-04' THEN 'Menengiç Kahvesi'
  WHEN 'DRINK-05' THEN 'Su'
  WHEN 'DRINK-06' THEN 'Kola'
  WHEN 'DRINK-07' THEN 'Gazoz'
  WHEN 'DRINK-08' THEN 'Maden Suyu'
  WHEN 'DRINK-09' THEN 'Limonata'
  WHEN 'DRINK-10' THEN 'Şalgam'
  ELSE item_name_tr END;
-- I07d: fixed display rate; amounts stay in US dollars.
INSERT INTO Exchange_Rates(currency_code,units_per_usd) VALUES ('TRY',51.0000);

-- I08: completed, seated, future, cancelled and no-show bookings.
-- Intervals are half-open: bookings 1003 and 1005 are back-to-back.
INSERT INTO Reservations(reservation_id,customer_id,table_id,starts_at,ends_at,party_size,status) VALUES
(1001,1001,1001,'2026-10-09 18:00:00','2026-10-09 20:00:00',2,'COMPLETED'),
(1002,1003,1002,'2026-10-10 18:00:00','2026-10-10 20:00:00',2,'SEATED'),
(1003,1004,1001,'2026-10-11 18:00:00','2026-10-11 20:00:00',4,'CONFIRMED'),
(1004,1002,1001,'2026-10-11 18:00:00','2026-10-11 20:00:00',2,'CANCELLED'),
(1005,1005,1001,'2026-10-11 20:00:00','2026-10-11 22:00:00',2,'CONFIRMED'),
(1006,1006,1004,'2026-10-09 20:00:00','2026-10-09 22:00:00',3,'NO_SHOW');
-- I09: start every bill OPEN so insert triggers can capture menu prices.
INSERT INTO Orders(order_id,customer_id,table_id,employee_id,order_type,ordered_at) VALUES
(1001,1001,1001,1002,'DINE_IN','2026-10-09 18:15:00'),
(1002,1002,NULL,1002,'TAKEAWAY','2026-10-10 12:10:00'),
(1003,1003,1002,1003,'DINE_IN','2026-10-10 18:05:00'),
(1004,NULL,1003,1002,'DINE_IN','2026-10-10 18:20:00'),
(1005,1004,NULL,1003,'TAKEAWAY','2026-10-10 13:00:00'),
(1006,1005,NULL,1002,'TAKEAWAY','2026-10-10 14:00:00');
-- I10: unit_price intentionally omitted; trigger captures the current menu price.
INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity,notes) VALUES
(1001,1,1003,2,'One portion without onion'),(1001,2,1008,2,NULL),(1001,3,1006,1,NULL),
(1002,1,1005,1,'Takeaway box'),(1002,2,1009,2,NULL),
(1003,1,1001,2,NULL),(1003,2,1004,2,NULL),(1003,3,1008,2,NULL),
(1004,1,1002,1,NULL),(1004,2,1007,2,NULL),
(1005,1,1003,1,NULL),(1005,2,1008,1,NULL);
-- Freeze bills before recording successful payments; leave 1004 OPEN.
UPDATE Orders SET status='BILLED' WHERE order_id IN (1001,1002,1003,1005);
UPDATE Orders SET status='CANCELLED' WHERE order_id=1006;
-- I11: split payment, full payments and one partial payment.
INSERT INTO Payments(payment_id,order_id,employee_id,amount,method,payment_reference,paid_at) VALUES
(1001,1001,1004,40.00,'CASH','DEMO-20261009-001A','2026-10-09 19:25:00'),
(1002,1001,1004,33.00,'CARD','DEMO-20261009-001B','2026-10-09 19:30:00'),
(1003,1002,1004,27.00,'CARD','DEMO-20261010-002','2026-10-10 12:20:00'),
(1004,1003,1004,20.00,'CASH','DEMO-20261010-003','2026-10-10 18:40:00'),
(1005,1005,1004,32.00,'BANK_TRANSFER','DEMO-20261010-005','2026-10-10 13:15:00');
UPDATE Orders SET status='CLOSED',closed_at='2026-10-09 19:30:00' WHERE order_id=1001;
UPDATE Orders SET status='CLOSED',closed_at='2026-10-10 12:20:00' WHERE order_id=1002;
UPDATE Orders SET status='CLOSED',closed_at='2026-10-10 13:15:00' WHERE order_id=1005;
-- I12: fulfillment links match both booking customer and dining table.
INSERT INTO Reservation_Orders(reservation_id,order_id) VALUES (1001,1001),(1002,1003);
COMMIT;

-- Expected totals (USD): 73.00, 27.00, 77.00, 21.00, 32.00, 0; unpaid billed order 1003: 57.00.
SELECT * FROM v_order_total_audit ORDER BY order_id;
SELECT * FROM v_order_balances ORDER BY order_id;
SELECT * FROM v_daily_sales ORDER BY sales_date;
