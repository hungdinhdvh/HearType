const VIETNAMESE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/** True when the text holds Vietnamese-only letters, a sign the Vietnamese IME (Telex/VNI) is on. */
export function hasVietnameseDiacritics(s: string): boolean {
  return VIETNAMESE.test(s.normalize('NFC'));
}
