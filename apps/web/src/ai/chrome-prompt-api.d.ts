// Minimal typing for Chrome's built-in Prompt API global, used only to check
// whether the on-device model is ready. Inference itself goes through Firebase AI Logic.
type LanguageModelAvailability = 'unavailable' | 'downloadable' | 'downloading' | 'available'

interface LanguageModelStatic {
  availability(options?: unknown): Promise<LanguageModelAvailability>
}

declare var LanguageModel: LanguageModelStatic | undefined
