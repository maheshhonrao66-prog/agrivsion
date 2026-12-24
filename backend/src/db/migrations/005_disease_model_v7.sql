-- Disease model v7 (Dec 2026): same EfficientNet-B0 graph, retrained with 17,095 extra
-- CC BY 4.0 field photos of potato, maize and tomato. Live metrics come from the ML service.

UPDATE model_versions SET version_tag = '7.0.0',
  dataset_source = 'PlantVillage + PlantDoc field photos + Indian crops: rice, wheat (LeafScanAI), cotton (AgML), chilli (COLD) + extra CC BY 4.0 potato, maize and tomato field photos'
  WHERE id = 'mv-disease-v1';

UPDATE model_versions SET version_tag = '2.1.0' WHERE id = 'mv-pest-v1';
