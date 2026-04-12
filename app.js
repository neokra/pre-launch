import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  getFirestore,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAehTCnY9gxSoO8yPUocOg81xiY6hKFkWY",
  authDomain: "game-2633c.firebaseapp.com",
  projectId: "game-2633c",
  storageBucket: "game-2633c.firebasestorage.app",
  messagingSenderId: "36961824521",
  appId: "1:36961824521:web:0cced8ff80620648a8add8"
};

const DAILY_REWARD_COINS = 10;
const DAILY_REWARD_MS = 24 * 60 * 60 * 1000;
const REFERRER_STORAGE_KEY = "referrerId";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const page = document.body.dataset.page || "";

let currentUserData = null;
let unsubscribeUserDoc = null;
let rewardCountdownId = null;

document.addEventListener("DOMContentLoaded", () => {
  detectReferralLink();
  startCountdown();
  setupAuthTabs();
  setupAuthForm();
  setupProfileForm();
  setupLogout();
  setupEarnCoinsButtons();
  setupRewardClaim();
  setupReferralCopy();
  setInitialLoadingState();
  watchAuthState();
});

function startCountdown() {
  const countdownElements = {
    days: document.getElementById("days"),
    hours: document.getElementById("hours"),
    minutes: document.getElementById("minutes"),
    seconds: document.getElementById("seconds")
  };

  if (Object.values(countdownElements).some((element) => !element)) {
    return;
  }

  const targetTime = new Date(2030, 0, 1, 0, 0, 0, 0).getTime();

  const renderCountdown = () => {
    const distance = Math.max(targetTime - Date.now(), 0);
    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((distance / (1000 * 60)) % 60);
    const seconds = Math.floor((distance / 1000) % 60);

    countdownElements.days.textContent = String(days);
    countdownElements.hours.textContent = formatUnit(hours);
    countdownElements.minutes.textContent = formatUnit(minutes);
    countdownElements.seconds.textContent = formatUnit(seconds);
  };

  renderCountdown();
  window.setInterval(renderCountdown, 1000);
}

function setupAuthTabs() {
  const loginTab = document.getElementById("loginTab");
  const registerTab = document.getElementById("registerTab");
  const form = document.getElementById("authForm");

  if (!loginTab || !registerTab || !form) {
    return;
  }

  const setMode = (mode) => {
    const isLogin = mode === "login";
    loginTab.classList.toggle("is-active", isLogin);
    registerTab.classList.toggle("is-active", !isLogin);
    loginTab.setAttribute("aria-selected", String(isLogin));
    registerTab.setAttribute("aria-selected", String(!isLogin));
    form.dataset.mode = mode;
    updateText("authSubmit", isLogin ? "Login" : "Create Account");

    const passwordField = document.getElementById("password");
    if (passwordField) {
      passwordField.autocomplete = isLogin ? "current-password" : "new-password";
    }

    setMessage("authMessage", "");
  };

  loginTab.addEventListener("click", () => setMode("login"));
  registerTab.addEventListener("click", () => setMode("register"));
  setMode("login");
}

function setupAuthForm() {
  const form = document.getElementById("authForm");
  if (!form) {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = form.email.value.trim();
    const password = form.password.value.trim();
    const mode = form.dataset.mode || "login";

    if (!email || !password) {
      setMessage("authMessage", "Email and password are required.", "error");
      return;
    }

    toggleLoading("authSpinner", true);
    disableElement("authSubmit", true);
    setMessage("authMessage", mode === "login" ? "Signing you in..." : "Creating your account...");

    try {
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await createUserProfile(credential.user, true);
        setMessage("authMessage", "Account created successfully. Redirecting...", "success");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        setMessage("authMessage", "Login successful. Redirecting...", "success");
      }

      window.setTimeout(() => {
        window.location.href = "index.html";
      }, 600);
    } catch (error) {
      setMessage("authMessage", normalizeFirebaseError(error), "error");
    } finally {
      toggleLoading("authSpinner", false);
      disableElement("authSubmit", false);
    }
  });
}

function setupProfileForm() {
  const form = document.getElementById("profileForm");
  if (!form) {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!auth.currentUser) {
      window.location.href = "auth.html";
      return;
    }

    try {
      toggleLoading("profileSpinner", true);
      setMessage("profileMessage", "Saving profile...");
      await updateDoc(doc(db, "users", auth.currentUser.uid), {
        username: form.username.value.trim()
      });
      setMessage("profileMessage", "Profile updated successfully.", "success");
    } catch (error) {
      setMessage("profileMessage", normalizeFirebaseError(error), "error");
    } finally {
      toggleLoading("profileSpinner", false);
    }
  });
}

function setupLogout() {
  const logoutButton = document.getElementById("logoutButton");
  if (!logoutButton) {
    return;
  }

  logoutButton.addEventListener("click", async () => {
    try {
      await signOut(auth);
      window.location.href = "index.html";
    } catch (error) {
      setMessage("profileMessage", normalizeFirebaseError(error), "error");
    }
  });
}

function setupEarnCoinsButtons() {
  document.querySelectorAll("[data-earn-coins]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      window.location.href = auth.currentUser ? "events.html" : "auth.html";
    });
  });
}

function setupRewardClaim() {
  const claimButton = document.getElementById("claimRewardButton");
  if (!claimButton) {
    return;
  }

  claimButton.addEventListener("click", async () => {
    if (!auth.currentUser) {
      window.location.href = "auth.html";
      return;
    }

    const userRef = doc(db, "users", auth.currentUser.uid);
    const lastClaimMs = getLastClaimMs(currentUserData?.lastClaim);
    const now = Date.now();

    if (lastClaimMs && now - lastClaimMs < DAILY_REWARD_MS) {
      setRewardCooldown(lastClaimMs + DAILY_REWARD_MS);
      setMessage("rewardMessage", `Reward locked. Next claim in ${formatDuration(lastClaimMs + DAILY_REWARD_MS - now)}.`, "error");
      return;
    }

    try {
      toggleLoading("rewardSpinner", true);
      disableElement("claimRewardButton", true);
      setMessage("rewardMessage", "Claiming daily reward...");

      await updateDoc(userRef, {
        coins: increment(DAILY_REWARD_COINS),
        lastClaim: serverTimestamp()
      });

      currentUserData = {
        ...(currentUserData || {}),
        coins: (Number.isFinite(currentUserData?.coins) ? currentUserData.coins : 0) + DAILY_REWARD_COINS,
        lastClaim: {
          toMillis: () => Date.now()
        }
      };
      updateText("eventCoins", String(currentUserData.coins));
      updateText("profileCoins", String(currentUserData.coins));
      updateText("coinBalance", String(currentUserData.coins));
      setMessage("rewardMessage", `Daily reward claimed. +${DAILY_REWARD_COINS} coins added.`, "success");
    } catch (error) {
      setMessage("rewardMessage", normalizeFirebaseError(error), "error");
    } finally {
      toggleLoading("rewardSpinner", false);
      refreshRewardAvailability();
    }
  });
}

function setupReferralCopy() {
  const copyButton = document.getElementById("copyReferralButton");
  if (!copyButton) {
    return;
  }

  copyButton.addEventListener("click", async () => {
    const referralLink = document.getElementById("referralLink");
    if (!referralLink || !referralLink.textContent) {
      return;
    }

    try {
      await navigator.clipboard.writeText(referralLink.textContent);
      setMessage("referralMessage", "Referral link copied.", "success");
    } catch (error) {
      setMessage("referralMessage", "Unable to copy link right now.", "error");
    }
  });
}

function setInitialLoadingState() {
  updateText("coinBalance", "Loading...");
  updateText("accountHint", "Loading account status...");
  updateText("profileEmail", "Loading...");
  updateText("profileCoins", "Loading...");
  updateText("eventCoins", "Loading...");
  updateText("rewardStatus", "Checking reward availability...");
}

function watchAuthState() {
  onAuthStateChanged(auth, async (user) => {
    toggleNav(user);

    if (!user) {
      stopUserSubscription();
      hydrateGuestUI();

      if (page === "profile" || page === "events") {
        window.location.href = "auth.html";
      }
      return;
    }

    if (page === "auth") {
      window.location.href = "index.html";
      return;
    }

    try {
      const snapshot = await ensureUserDocument(user);
      currentUserData = snapshot.data() || {};
      hydrateUserUI(user, currentUserData);
      subscribeToUserDocument(user);
    } catch (error) {
      const message = normalizeFirebaseError(error);
      setMessage("profileMessage", message, "error");
      setMessage("rewardMessage", message, "error");
      setMessage("referralMessage", message, "error");
      updateText("accountHint", "Profile data is temporarily unavailable.");
    }
  });
}

// Stores a referral id from ?ref=USER_ID so it can be attached during signup.
function detectReferralLink() {
  const params = new URLSearchParams(window.location.search);
  const referrerId = params.get("ref");

  if (referrerId) {
    localStorage.setItem(REFERRER_STORAGE_KEY, referrerId);
  }
}

async function createUserProfile(user, applyReferral = false) {
  const userRef = doc(db, "users", user.uid);
  const referrerId = applyReferral ? localStorage.getItem(REFERRER_STORAGE_KEY) : "";
  const userData = {
    email: user.email || "",
    coins: 0,
    username: "",
    createdAt: serverTimestamp()
  };

  if (applyReferral && referrerId) {
    userData.referredBy = referrerId;
  }

  // Ensure every signed-up user has a Firestore document with stable defaults.
  await setDoc(userRef, userData, { merge: true });
}

async function ensureUserDocument(user) {
  const userRef = doc(db, "users", user.uid);
  const snapshot = await getDoc(userRef);

  if (!snapshot.exists()) {
    await createUserProfile(user);
    return getDoc(userRef);
  }

  const data = snapshot.data() || {};
  const needsBackfill =
    typeof data.email === "undefined" ||
    typeof data.coins === "undefined" ||
    typeof data.username === "undefined" ||
    typeof data.referralCode === "undefined" ||
    typeof data.referredBy === "undefined" ||
    typeof data.referralCount === "undefined" ||
    typeof data.referralEarnings === "undefined";

  if (needsBackfill) {
    await setDoc(
      userRef,
      {
        email: typeof data.email === "string" ? data.email : user.email || "",
        coins: asNumber(data.coins),
        username: typeof data.username === "string" ? data.username : "",
        referralCode: typeof data.referralCode === "string" ? data.referralCode : user.uid,
        referredBy: typeof data.referredBy === "string" ? data.referredBy : "",
        referralCount: asNumber(data.referralCount),
        referralEarnings: asNumber(data.referralEarnings)
      },
      { merge: true }
    );
    return getDoc(userRef);
  }

  return snapshot;
}

function subscribeToUserDocument(user) {
  stopUserSubscription();

  unsubscribeUserDoc = onSnapshot(
    doc(db, "users", user.uid),
    async (snapshot) => {
      if (!snapshot.exists()) {
        await createUserProfile(user);
        return;
      }

      currentUserData = snapshot.data() || {};
      hydrateUserUI(user, currentUserData);
    },
    (error) => {
      const message = normalizeFirebaseError(error);
      setMessage("profileMessage", message, "error");
      setMessage("rewardMessage", message, "error");
      setMessage("referralMessage", message, "error");
    }
  );
}

function stopUserSubscription() {
  if (unsubscribeUserDoc) {
    unsubscribeUserDoc();
    unsubscribeUserDoc = null;
  }

  if (rewardCountdownId) {
    window.clearInterval(rewardCountdownId);
    rewardCountdownId = null;
  }
}

function hydrateGuestUI() {
  currentUserData = null;
  updateText("coinBalance", "0");
  updateText("accountHint", "Connect your account to sync rewards.");
  updateText("profileEmail", "Guest");
  updateText("profileCoins", "0");
  updateText("eventCoins", "0");
  updateText("rewardStatus", "Login required to claim your daily reward.");
  updateText("referralLink", "Login to generate your referral link.");
  setMessage("rewardMessage", "");
  setMessage("referralMessage", "");

  const usernameField = document.getElementById("username");
  if (usernameField) {
    usernameField.value = "";
  }

  disableElement("claimRewardButton", false);
}

function hydrateUserUI(user, data = {}) {
  const coins = Number.isFinite(data.coins) ? data.coins : 0;
  const username = typeof data.username === "string" ? data.username : "";

  updateText("coinBalance", String(coins));
  updateText("accountHint", user.email || "Signed in");
  updateText("profileEmail", user.email || "No email");
  updateText("profileCoins", String(coins));
  updateText("eventCoins", String(coins));

  const referralLink = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, "index.html")}?ref=${user.uid}`;
  updateText("referralLink", referralLink);

  const usernameField = document.getElementById("username");
  if (usernameField) {
    usernameField.value = username;
  }

  refreshRewardAvailability();
}

function refreshRewardAvailability() {
  const claimButton = document.getElementById("claimRewardButton");
  const lastClaimMs = getLastClaimMs(currentUserData?.lastClaim);

  if (!claimButton) {
    return;
  }

  if (!auth.currentUser) {
    updateText("rewardStatus", "Login required to claim your daily reward.");
    disableElement("claimRewardButton", false);
    return;
  }

  if (!lastClaimMs) {
    updateText("rewardStatus", `Reward ready. Claim ${DAILY_REWARD_COINS} coins now.`);
    disableElement("claimRewardButton", false);
    clearRewardTimer();
    return;
  }

  const nextClaimAt = lastClaimMs + DAILY_REWARD_MS;
  if (Date.now() >= nextClaimAt) {
    updateText("rewardStatus", `Reward ready. Claim ${DAILY_REWARD_COINS} coins now.`);
    disableElement("claimRewardButton", false);
    clearRewardTimer();
    return;
  }

  setRewardCooldown(nextClaimAt);
}

function setRewardCooldown(nextClaimAt) {
  const claimButton = document.getElementById("claimRewardButton");
  if (!claimButton) {
    return;
  }

  clearRewardTimer();

  const updateCooldown = () => {
    const remaining = Math.max(nextClaimAt - Date.now(), 0);

    if (remaining === 0) {
      updateText("rewardStatus", `Reward ready. Claim ${DAILY_REWARD_COINS} coins now.`);
      disableElement("claimRewardButton", false);
      clearRewardTimer();
      return;
    }

    updateText("rewardStatus", `Next reward in ${formatDuration(remaining)}.`);
    disableElement("claimRewardButton", true);
  };

  updateCooldown();
  rewardCountdownId = window.setInterval(updateCooldown, 1000);
}

function clearRewardTimer() {
  if (rewardCountdownId) {
    window.clearInterval(rewardCountdownId);
    rewardCountdownId = null;
  }
}

function getLastClaimMs(lastClaim) {
  if (!lastClaim) {
    return 0;
  }

  if (typeof lastClaim.toMillis === "function") {
    return lastClaim.toMillis();
  }

  if (lastClaim.seconds) {
    return lastClaim.seconds * 1000;
  }

  return 0;
}

function toggleNav(user) {
  document.querySelectorAll(".auth-only").forEach((element) => {
    element.classList.toggle("hidden", !user);
  });

  document.querySelectorAll(".guest-only").forEach((element) => {
    element.classList.toggle("hidden", Boolean(user));
  });
}

function updateText(id, value) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = value;
  }
}

function setMessage(id, message, type = "") {
  const element = document.getElementById(id);
  if (!element) {
    return;
  }

  element.textContent = message;
  element.classList.remove("is-error", "is-success");

  if (type === "error") {
    element.classList.add("is-error");
  } else if (type === "success") {
    element.classList.add("is-success");
  }
}

function toggleLoading(id, isLoading) {
  const element = document.getElementById(id);
  if (element) {
    element.classList.toggle("hidden", !isLoading);
  }
}

function disableElement(id, disabled) {
  const element = document.getElementById(id);
  if (element) {
    element.disabled = disabled;
  }
}

function formatUnit(value) {
  return String(value).padStart(2, "0");
}

function formatDuration(milliseconds) {
  const totalSeconds = Math.ceil(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${formatUnit(hours)}h ${formatUnit(minutes)}m ${formatUnit(seconds)}s`;
}

function normalizeFirebaseError(error) {
  const code = error?.code || "";
  const lookup = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-credential": "Invalid email or password.",
    "auth/invalid-login-credentials": "Invalid email or password.",
    "auth/missing-password": "Password is required.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/user-not-found": "No account was found with that email.",
    "auth/wrong-password": "Incorrect password. Please try again.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "permission-denied": "You do not have permission to perform this action."
  };

  return lookup[code] || error?.message || "Something went wrong. Please try again.";
}
