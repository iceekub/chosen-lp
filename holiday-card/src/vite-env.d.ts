/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CARD_DIST?: boolean | string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
