-- CreateTable
CREATE TABLE "AnalysisLog" (
    "id" SERIAL NOT NULL,
    "youtubeVideoId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "isHowToVWVideo" BOOLEAN,
    "categories" JSONB,
    "vwTypes" JSONB,
    "tags" JSONB,
    "confidence" DOUBLE PRECISION,
    "promptTokens" INTEGER,
    "completionTokens" INTEGER,
    "totalTokens" INTEGER,
    "decisionStatus" "VideoStatus",
    "source" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "videoId" INTEGER,

    CONSTRAINT "AnalysisLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnalysisLog_youtubeVideoId_idx" ON "AnalysisLog"("youtubeVideoId");

-- CreateIndex
CREATE INDEX "AnalysisLog_createdAt_idx" ON "AnalysisLog"("createdAt");

-- AddForeignKey
ALTER TABLE "AnalysisLog" ADD CONSTRAINT "AnalysisLog_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE SET NULL ON UPDATE CASCADE;
