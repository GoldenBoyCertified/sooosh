// Tipos mínimos de las APIs de extensión que usamos (sin añadir @types/chrome). Chrome y Safari exponen `chrome.*` con promesas en MV3.
declare const __TEST__: boolean

type ExtMessage = Record<string, unknown>
type ExtSender = { id?: string; url?: string; tab?: { id?: number; windowId?: number } }

declare const chrome: {
  runtime: {
    id: string
    sendMessage(message: ExtMessage): Promise<unknown>
    onMessage: { addListener(listener: (message: ExtMessage, sender: ExtSender, sendResponse: (response?: unknown) => void) => boolean | void): void }
  }
  storage: {
    local: {
      get(keys: string | string[] | null): Promise<Record<string, unknown>>
      set(items: Record<string, unknown>): Promise<void>
      clear(): Promise<void>
    }
  }
  scripting: { executeScript(options: { target: { tabId: number }; files: string[] }): Promise<unknown> }
  tabs: { captureVisibleTab(windowId: number, options: { format: "jpeg" | "png"; quality?: number }): Promise<string> }
  action: { onClicked: { addListener(listener: (tab: { id?: number }) => void): void } }
}
