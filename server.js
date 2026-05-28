const express = require("express");
const cors = require("cors");
const admin = require("firebase-admin");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Firebase Admin SDK key file
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// CPX settings
const CPX_SECURITY_HASH = "u8WpvcMtKPpcXT4Th5OOhlE5SfS6A8Wb";
const COINS_PER_USD = 1000;

// Test route
app.get("/", (req, res) => {
  res.send("RewardEarn CPX Postback Server Running ✅");
});

// CPX postback route
app.get("/postback", async (req, res) => {
  try {
    const {
      status,
      trans_id,
      user_id,
      amount_local,
      amount_usd,
      offer_id,
      hash
    } = req.query;

    if (!user_id) {
      return res.status(400).send("Missing user_id");
    }

    if (!trans_id) {
      return res.status(400).send("Missing trans_id");
    }

    // Duplicate transaction check
    const txRef = db.collection("cpx_transactions").doc(trans_id);
    const txSnap = await txRef.get();

    if (txSnap.exists) {
      return res.send("Duplicate transaction ignored");
    }

    const usd = Number(amount_usd || 0);
    const coins = Math.max(1, Math.floor(usd * COINS_PER_USD));

    const userRef = db.collection("users").doc(user_id);
    const userSnap = await userRef.get();

    if (!userSnap.exists) {
      return res.status(404).send("User not found");
    }

    // status 1 = completed
    if (String(status) === "1") {
      await userRef.update({
        coins: admin.firestore.FieldValue.increment(coins)
      });

      await db.collection("logs").add({
        email: user_id,
        type: "cpx_reward",
        coins,
        amount_usd: usd,
        offer_id: offer_id || "",
        trans_id,
        date: new Date().toLocaleString()
      });
    }

    await txRef.set({
      user_id,
      status: status || "",
      trans_id,
      amount_local: amount_local || "",
      amount_usd: amount_usd || "",
      offer_id: offer_id || "",
      hash: hash || "",
      coins,
      createdAt: new Date()
    });

    res.send("OK");

  } catch (err) {
    console.error(err);
    res.status(500).send("Server error: " + err.message);
  }
});

app.listen(PORT, () => {
  console.log("Postback server running on port " + PORT);
});