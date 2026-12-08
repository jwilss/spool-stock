// The firebase block comes from your Firebase project settings.
// The API key is never committed: it's added when the website is published, and by tools/bundle.mjs from
// private/firebase-api-key.txt when the apps are built.
// firestore.rules is what keeps your data private.
window.SPOOL_CONFIG = {
  // The website the phone uses. Sticker QR codes hold this address, so set it before printing.
  siteUrl: "https://jwilss.github.io/spool-stock/",
  readerUrl: "https://claude.ai/artifact/Ey28eUH1wfwYAZwTMJrQGm",
  firebase: {
    apiKey: "__FIREBASE_API_KEY__",
    authDomain: "spool-stock.firebaseapp.com",
    projectId: "spool-stock",
    storageBucket: "spool-stock.firebasestorage.app",
    messagingSenderId: "480785711312",
    appId: "1:480785711312:web:955a29cf39e02e08d45ed5",
  },
};
