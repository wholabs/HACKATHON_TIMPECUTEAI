ALTER TABLE "EducationArticleImage" ADD COLUMN "id" TEXT;

UPDATE "EducationArticleImage"
SET "id" = "articleId";

ALTER TABLE "EducationArticleImage" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "EducationArticleImage" DROP CONSTRAINT "EducationArticleImage_pkey";
ALTER TABLE "EducationArticleImage" ADD CONSTRAINT "EducationArticleImage_pkey" PRIMARY KEY ("id");
ALTER TABLE "EducationArticleImage" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "EducationArticleImage_articleId_position_idx"
ON "EducationArticleImage"("articleId", "position");
