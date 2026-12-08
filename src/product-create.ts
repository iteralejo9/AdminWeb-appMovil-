import { validSheetPrice } from './validation.ts';

export function productExtras(form: { category: string; unit: string; aluminumChargeMode: string; length: string; width: string; height: string; sheetPrice: string }): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  const mm = (value: string): number => {
    const v = value.trim().replace(',', '.');
    if (!/^\d+(?:\.\d)?$/.test(v)) throw new Error('Revisa las medidas en centímetros.');
    const [whole, decimal = '0'] = v.split('.');
    const n = Number(whole + decimal);
    if (!Number.isSafeInteger(n) || n <= 0 || n > 2147483647) throw new Error('Revisa las medidas en centímetros.');
    return n;
  };
  if (form.category === 'ALUMINUM') {
    if (!['POR_METRO', 'BARRA_COMPLETA', 'POR_PIEZA'].includes(form.aluminumChargeMode) || (form.aluminumChargeMode === 'POR_METRO' ? form.unit !== 'METER' : !['UNIT', 'METER'].includes(form.unit))) throw new Error('La forma de cobro no es compatible con la unidad.');
    result.aluminumChargeMode = form.aluminumChargeMode;
    result.lengthMm = mm(form.length);
  }
  if (form.category === 'GLASS') {
    if (form.width.trim()) result.widthMm = mm(form.width);
    if (form.height.trim()) result.heightMm = mm(form.height);
    if (form.sheetPrice.trim()) {
      if (!validSheetPrice(form.sheetPrice)) throw new Error('Revisa el precio de plancha.');
      result.sheetPrice = form.sheetPrice.trim().replace(',', '.');
    }
  }
  return result;
}
