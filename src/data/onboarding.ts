// Tarla artık anketten ÖNCE ekleniyor; ürün ve alan bilgisi tarladan geliyor.
// Bu yüzden anket yalnızca iki kısa sorudan oluşuyor (indeksler kayıtta kullanılıyor:
// 0 = kullanım şekli, 1 = ilgi alanları).
export const onboardingQuestions = [
  {
    title: 'Tarlan eklendi! TarlaPusula’yı nasıl kullanacaksın?',
    subtitle: 'İki kısa soru kaldı. İstersen atlayabilirsin.',
    multi: false,
    options: [
      ['👨‍🌾', 'Üreticiyim'],
      ['👨‍🔬', 'Ziraat uzmanı / danışmanım'],
      ['🛒', 'Ürün almak için kullanacağım'],
      ['👀', 'Şimdilik inceliyorum'],
    ],
  },
  {
    title: 'En çok hangi konularda yardımcı olalım?',
    subtitle: 'İstediğin kadarını seçebilirsin.',
    multi: true,
    options: [
      ['🌦️', 'Hava & risk'],
      ['🐛', 'Hastalık & zararlı'],
      ['🧪', 'Gübre / toprak'],
      ['💰', 'Maliyet yönetimi'],
      ['📈', 'Piyasa takibi'],
      ['🏛️', 'Destekler / teşvikler'],
    ],
  },
];
