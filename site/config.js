// The firebase block comes from your Firebase project settings.
// The API key is never committed: tools/bundle.mjs adds it from private/firebase-api-key.txt when it builds the apps.
// firestore.rules is what keeps your data private.
window.SPOOL_CONFIG = {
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
