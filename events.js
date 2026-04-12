import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  updateDoc,
  increment,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// 🔥 YOUR FIREBASE CONFIG
const firebaseConfig = {
  apiKey: "AIzaSyAehTCnY9gxSoO8yPUocOg81xiY6hKFkWY",
  authDomain: "game-2633c.firebaseapp.com",
  projectId: "game-2633c",
  storageBucket: "game-2633c.firebasestorage.app",
  messagingSenderId: "36961824521",
  appId: "1:36961824521:web:0cced8ff80620648a8add8"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const DAILY_REWARD = 5;
const COOLDOWN = 24 * 60 * 60 * 1000;

let currentUser = null;
let userData = null;

// 🚀 START
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "auth.html";
    return;
  }

  currentUser = user;

  const snap = await getDoc(doc(db, "users", user.uid));
  userData = snap.data();

  updateUI();
  setupReferral();
  setupReward();
});

// ----------------------
// UI UPDATE
// ----------------------
function updateUI() {
  const coins = userData?.coins || 0;
  document.getElementById("eventCoins").textContent = coins;
}

// ----------------------
// DAILY REWARD
// ----------------------
function setupReward() {
  const btn = document.getElementById("claimRewardButton");

  btn.addEventListener("click", async () => {
    const last = userData?.lastClaim?.toMillis?.() || 0;
    const now = Date.now();

    if (now - last < COOLDOWN) {
      document.getElementById("rewardMessage").textContent = "Come back later.";
      return;
    }

    await updateDoc(doc(db, "users", currentUser.uid), {
      coins: increment(DAILY_REWARD),
      lastClaim: serverTimestamp()
    });

    document.getElementById("rewardMessage").textContent = "+5 coins!";
    location.reload();
  });
}

// ----------------------
// REFERRAL SYSTEM
// ----------------------
function setupReferral() {
  const input = document.getElementById("referralLinkInput");
  const copyBtn = document.getElementById("copyReferralButton");

  const link = `${window.location.origin}/pre-launch/index.html?ref=${currentUser.uid}`;

  input.value = link;

  copyBtn.addEventListener("click", () => {
    navigator.clipboard.writeText(link);
    document.getElementById("referralMessage").textContent = "Copied!";
  });
}