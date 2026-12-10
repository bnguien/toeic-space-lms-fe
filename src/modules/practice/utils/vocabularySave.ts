/**
 * LMS stand-in for TOEIC Space's `importVocabularyWords` (vocabulary module). The LMS backend has
 * no learner word library, so explanation cards hide "Lưu từ" (`canSaveWords` defaults to false)
 * and this is never reached; it fails if a caller turns saving on.
 */
export interface VocabularyImportItem {
  headword: string;
  meaningVi?: string;
  phonetic?: string;
  partOfSpeech?: string;
  example?: string;
  exampleVi?: string;
}

export interface VocabularyImportRequest {
  items: VocabularyImportItem[];
  folderId?: string | null;
  createFoldersFromCategories: boolean;
}

export const importVocabularyWords = async (
  request: VocabularyImportRequest,
): Promise<{ failed: { index: number; headword: string; code: string }[] }> => {
  void request;
  throw new Error("Word library is not available in the LMS.");
};
