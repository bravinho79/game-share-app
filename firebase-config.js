// Configuración pública de la aplicación web GameShare en Firebase.
// La seguridad depende de Firebase Authentication y reglas de Firestore.
export const firebaseConfig = {
  apiKey: "AIzaSyAfqpzAMgT9_kQpSOplehpIP-Aw5eJWsG4",
  authDomain: "gameshare-ff557.firebaseapp.com",
  projectId: "gameshare-ff557",
  storageBucket: "gameshare-ff557.firebasestorage.app",
  messagingSenderId: "186241264985",
  appId: "1:186241264985:web:a52030d17d549936813048",
  measurementId: "G-KD7TJPLDJ8"
};

// UID del creador obtenido de Firebase Authentication → Usuarios.
// Debe coincidir con el UID configurado en firestore.rules.
export const creatorUid = 'kMn151Uv3GP2nnfkZXl5FwKxhsy2';
