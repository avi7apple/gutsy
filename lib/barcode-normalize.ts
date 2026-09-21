/** GS1 mod-10 check digit for GTIN-12/13 payload (digits without check). */
export function computeGtinCheckDigit(dataDigits: string): string {
  const digits = dataDigits.replace(/\D/g, "");
  if (!digits) return "";

  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const posFromRight = digits.length - i;
    sum += Number(digits[i]) * (posFromRight % 2 === 0 ? 1 : 3);
  }

  return String((10 - (sum % 10)) % 10);
}

/** Canonical key for matching seed UPC-A, OFF EAN-13, and padded store PLUs. */
export function canonicalBarcodeKey(barcode: string): string {
  const digits = barcode.replace(/\D/g, "");
  if (!digits) return "";

  // US EAN-13 is typically 0 + 12-digit UPC-A.
  if (digits.length === 13 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  if (digits.length === 12) {
    return digits;
  }
  // GTIN-13 without a leading zero (e.g. Aldi 409910…) — compare on 12-digit base.
  if (digits.length === 13) {
    return digits.slice(0, 12);
  }

  return digits.replace(/^0+/, "") || "0";
}

/** Barcode forms to try against Open Food Facts / USDA. */
export function getGtinLookupVariants(barcode: string): string[] {
  const digits = barcode.replace(/\D/g, "");
  if (!digits) return [];

  const variants = new Set<string>([digits]);
  const stripped = digits.replace(/^0+/, "") || "0";
  variants.add(stripped);

  if (digits.length === 12) {
    variants.add(`0${digits}`);
    variants.add(`${digits}${computeGtinCheckDigit(digits)}`);
  } else if (digits.length === 13 && digits.startsWith("0")) {
    variants.add(digits.slice(1));
  } else if (digits.length === 13) {
    variants.add(digits.slice(0, 12));
    variants.add(`0${digits.slice(0, 12)}`);
  } else if (digits.length === 8) {
    variants.add(digits.padStart(12, "0"));
    variants.add(digits.padStart(13, "0"));
  }

  return [...variants];
}
