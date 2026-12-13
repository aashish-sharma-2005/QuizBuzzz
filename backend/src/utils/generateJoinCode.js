const crypto = require("crypto");
const Competition = require("../models/Competition");

// No 0/O/1/I so codes are easy to read out in a classroom
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(len = 6) {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

async function generateJoinCode() {
  for (let i = 0; i < 10; i++) {
    const code = randomCode();
    if (!(await Competition.exists({ joinCode: code }))) return code;
  }
  return randomCode(8);
}

module.exports = { generateJoinCode, randomCode };
