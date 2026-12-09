ALTER TABLE publishing_accounts
 MODIFY COLUMN platform ENUM('tiktok','facebook','threads','youtube','instagram') NOT NULL,
 ADD COLUMN organization_id VARCHAR(200) NOT NULL,
 ADD COLUMN account_type VARCHAR(40) NOT NULL;
