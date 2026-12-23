-- Initialize empty V4 databases. Fineract owns schema migrations.
\getenv app_password V4_DB_PASSWORD
CREATE ROLE fineract LOGIN PASSWORD :'app_password';
CREATE DATABASE fineract_tenants OWNER fineract;
CREATE DATABASE fineract_default OWNER fineract;
