import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const modal = readFileSync("src/components/ui/Modal.jsx", "utf8");
const status = readFileSync("src/app/dashboard/status/page.js", "utf8");
const form = readFileSync("src/features/booking/components/FormBookingBaru.jsx", "utf8");

assert.match(modal, /maxHeight = ""/);
assert.match(modal, /style=\{maxHeight \? \{ maxHeight \} : undefined\}/);
assert.match(status, /maxHeight="min\(760px, 90dvh\)"[^>]*contentClassName="px-0 py-0"/);
assert.match(form, /mode === "modal" \? "mx-auto max-w-\[600px\] rounded-\[14px\]"/);
console.log("Modal Booking Baru: sizing contract OK");
