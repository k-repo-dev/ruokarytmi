/**
 * Weight used for protein and the fat minimum: body weight, unless BMI is 30 or more, then the
 * weight at BMI 25 for this height (E9).
 */
export function referenceWeightKg(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return bmi >= 30 ? 25 * heightM * heightM : weightKg;
}
