-- Initialize database with proper permissions
CREATE USER authuser WITH PASSWORD 'authpass';
CREATE DATABASE "auth-db" OWNER authuser;
GRANT ALL PRIVILEGES ON DATABASE "auth-db" TO authuser;

-- Connect to auth-db and grant schema permissions
\c auth-db
GRANT ALL ON SCHEMA public TO authuser;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO authuser;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO authuser;
