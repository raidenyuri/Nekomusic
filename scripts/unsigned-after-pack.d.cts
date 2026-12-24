declare function afterPack(context: {
  electronPlatformName: string
  appOutDir: string
}): Promise<void>

declare namespace afterPack {
  function ensureUnsignedUpdateConfig(content: string): string
}

export = afterPack
