-- ARCHIVE ONLY: applied on 2026-12-06 after explicit owner approval. DO NOT IMPORT AGAIN.
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Archive only: Gaziantep menu already applied. Do not import.';
-- Applied using a verified private backup and one guarded transaction.
-- Target: turquoise_shared_db only. No DELETE, DROP, ALTER or migration.
-- Do not run this manually: the reviewed application script verifies the existing menu snapshot first.
-- Proposed numeric amounts are UI-display values; no currency conversion.
START TRANSACTION;
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-SOUP-01','Beyran Çorbası','Sarımsaklı et suyu, kuzu eti ve pirinçle hazırlanan Gaziantep beyranı.','Soups','280.00','uploads/menu/gaziantep/beyran.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-LOCAL-01','Antep Yuvalaması','Yoğurt, et, nohut ve küçük pirinç köfteleriyle hazırlanan yöresel yemek.','Local Dishes','320.00','uploads/menu/gaziantep/yuvalama.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-START-01','Antep İçli Köfte','İnce bulgurlu dış harç içinde kıyma ve cevizle hazırlanan içli köfte.','Starters','160.00','uploads/menu/gaziantep/icli-kofte.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-GRILL-01','Alinazik Kebabı','Közlenmiş patlıcan ve sarımsaklı yoğurt üzerinde kuzu eti.','Grills','520.00','uploads/menu/gaziantep/alinazik.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-PIDE-01','Antep Lahmacunu','İnce hamur üzerinde sarımsaklı kıymalı harçla taş fırında pişirilir.','Pide','190.00','uploads/menu/gaziantep/lahmacun.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-DESSERT-01','Antep Fıstıklı Baklava','Antep fıstığı ve sade yağla hazırlanan kat kat baklava.','Desserts','220.00','uploads/menu/gaziantep/baklava.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-DESSERT-02','Antep Katmeri','İnce hamur, kaymak ve Antep fıstığıyla hazırlanan sıcak tatlı.','Desserts','260.00','uploads/menu/gaziantep/katmer.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-DRINK-01','Menengiç Kahvesi','Kavrulmuş menengiçten hazırlanan geleneksel sıcak içecek.','Drinks','90.00','uploads/menu/gaziantep/menengic.jpg',1);
INSERT INTO Menu_Items(item_code,item_name,description,category,current_price,image_path,is_available) VALUES('GZ-DRINK-02','Ayran','Yoğurt, su ve tuzla hazırlanan soğuk içecek.','Drinks','50.00','uploads/menu/gaziantep/ayran.jpg',1);
-- Optional replacement display: hides old items; keeps every historical reference intact.
UPDATE Menu_Items SET is_available=0 WHERE item_code IN ('SOUP-01','SALAD-01','MAIN-01','MAIN-02','MAIN-03','DESSERT-01','DRINK-01','DRINK-02','DRINK-03','0125');
COMMIT;
