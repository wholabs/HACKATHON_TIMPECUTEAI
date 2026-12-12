-- CreateTable
CREATE TABLE "EducationArticleImage" (
    "articleId" TEXT NOT NULL,
    "contentType" VARCHAR(32) NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EducationArticleImage_pkey" PRIMARY KEY ("articleId")
);

-- AddForeignKey
ALTER TABLE "EducationArticleImage" ADD CONSTRAINT "EducationArticleImage_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "EducationArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
