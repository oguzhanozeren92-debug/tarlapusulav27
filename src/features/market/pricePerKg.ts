/**
 * TOBB kayıtlarında birim hep "KG" yazar ama bazı borsalar ton fiyatı girer (mısır 12.881 = 12,88 TL/kg).
 * Borsada kilosu 5.000 TL'yi bulan ürün yoktur; üstü ton fiyatıdır.
 */
export const pricePerKg = (price: number) => (price >= 5000 ? price / 1000 : price);
