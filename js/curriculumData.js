/* =========================================================
   curriculumData.js — Müfredat konu tohum listeleri
   (9-12. Sınıf, TYT/AYT, Üniversite, Maarif 1./2. Aşama)
   ========================================================= */

export const CURRICULUM_SEED = {
  /* ---------------- Lise (9-11 Maarif Modeli, 12 Eski Müfredat) ---------------- */
  "9. Sınıf": {
    "Matematik": [
      "Sayı Kümeleri", "Doğal Sayılar ve Tam Sayılar", "Rasyonel Sayılar", "Ondalık Gösterimler",
      "Üslü Sayılar", "Köklü Sayılar", "Aralıklar",
      "Doğrusal Fonksiyonlar", "Mutlak Değer", "Denklemler", "Eşitsizlikler",
      "Üçgende Açılar", "Üçgende Kenar-Açı İlişkileri", "Üçgen Eşitsizliği", "Dik Üçgen",
      "Dönüşüm Geometrisi", "Eşlik", "Benzerlik", "Tales Teoremi", "Öklid Bağıntıları", "Pisagor Teoremi",
      "Problem Çözme Stratejileri", "Algoritma", "Mantık Bağlaçları", "Koşul ve Döngü",
      "Veri Toplama", "Veri Düzenleme ve Grafikler", "Merkezi Eğilim Ölçüleri", "Veri Yorumlama",
      "Deneysel Olasılık", "Teorik Olasılık", "Olasılık Hesaplamaları"
    ],
    "Fizik": [
      "Fizik Bilimi ve Kariyer Keşfi", "Ölçme ve Birimler", "Skaler ve Vektörel Büyüklükler",
      "Temel Kuvvetler", "Hareket", "Konum ve Yer Değiştirme", "Hız ve Sürat", "İvme",
      "Basınç", "Sıvı Basıncı", "Kaldırma Kuvveti", "Bernoulli İlkesi",
      "İç Enerji", "Isı ve Sıcaklık", "Hâl Değişimi", "Isı Aktarımı"
    ],
    "Kimya": [
      "Kimya ve Güvenlik", "Laboratuvar Malzemeleri", "Atom ve Periyodik Tablo",
      "Kimyasal Türler Arası Etkileşimler", "Kimyasal Bağlar", "Molekül Yapıları",
      "Katı ve Sıvıların Özellikleri", "Nanoparçacıklar", "Kimya ve Çevre"
    ],
    "Biyoloji": [
      "Bilimsel Yöntem", "Canlıların Ortak Özellikleri", "Virüsler",
      "Canlıların Sınıflandırılması", "Biyoçeşitlilik",
      "Su ve Mineraller", "Karbonhidratlar", "Yağlar", "Proteinler", "Enzimler",
      "Hücre Yapısı", "Organeller", "Madde Geçişi"
    ],
    "Türk Dili ve Edebiyatı": [
      "Sözün İnceliği", "Anlam Arayışı", "Anlamın Yapı Taşları", "Dilin Zenginliği",
      "Metin Türleri", "Sözcükte ve Cümlede Anlam", "Dil Bilgisi", "Yazım ve Noktalama",
      "Okuma Becerileri", "Yazma Becerileri", "Dinleme ve Konuşma"
    ],
    "Tarih": [
      "Tarih ve Zaman", "Tarih Yazıcılığı ve Kaynaklar", "Geçmişin İnşa Sürecinde Tarih",
      "Eski Çağ Medeniyetleri", "Anadolu Uygarlıkları",
      "Orta Çağ Medeniyetleri", "İslam Medeniyeti", "Türk-İslam Devletleri",
      "Orta Çağ'da Ticaret ve Kültür"
    ],
    "Coğrafya": [
      "Coğrafyanın Doğası", "Mekânsal Bilgi Teknolojileri",
      "Doğal Sistemler ve Süreçler", "Beşerî Sistemler ve Süreçler",
      "Ekonomik Faaliyetler ve Etkileri", "Afetler ve Sürdürülebilir Çevre"
    ]
  },
  "10. Sınıf": {
    "Matematik": [
      "Dik Üçgende Trigonometri", "Trigonometrik Oranlar", "Yardımcı Elemanlar",
      "Sinüs Teoremi", "Kosinüs Teoremi", "Üçgende Alan",
      "Veri Toplama", "Grafikler", "Merkezi Eğilim ve Yayılım Ölçüleri",
      "Asal Sayılar", "Bölünebilme", "EBOB-EKOK",
      "Fonksiyonlar", "Karesel Fonksiyonlar", "Karekök Fonksiyonu", "Rasyonel Fonksiyonlar", "Fonksiyon Grafikleri",
      "Sayma", "Permütasyon", "Kombinasyon", "Algoritma",
      "Koordinat Düzlemi", "Doğru Denklemi", "Nokta-Doğru İlişkisi",
      "Deneysel ve Teorik Olasılık"
    ],
    "Fizik": [
      "Hareket", "Düzgün Doğrusal Hareket", "İvmeli Hareket",
      "Newton'un Hareket Yasaları", "Kuvvet ve Hareket",
      "Enerji Türleri", "Enerjinin Korunumu", "İş ve Güç",
      "Elektrik Akımı", "Direnç ve Ohm Yasası", "Basit Elektrik Devreleri",
      "Dalgalar", "Ses Dalgaları", "Işık ve Dalga Özellikleri"
    ],
    "Kimya": [
      "Kimyasal Tepkimeler", "Gazlar",
      "Çözeltiler", "Karışımlar", "Madde Çeşitliliği",
      "Çevre ve Kaynaklar", "Sürdürülebilirlik"
    ],
    "Biyoloji": [
      "Canlılarda Enerji Akışı", "Fotosentez", "Solunum", "Beslenme", "Metabolizma",
      "Canlı-Çevre İlişkileri", "Ekosistem", "Popülasyon", "Sürdürülebilirlik"
    ],
    "Türk Dili ve Edebiyatı": [
      "Sözün Ezgisi", "Kelimelerin Ritmi", "Dünden Bugüne", "Nesillerin Mirası",
      "Metin Türleri", "Dil Bilgisi", "Yazım ve Noktalama", "Okuma ve Yazma Becerileri"
    ],
    "Tarih": [
      "Türkistan'dan Türkiye'ye (1040-1299)",
      "Türklerin Anadolu'ya Yönelişi", "Büyük Selçuklu Devleti", "Anadolu Selçuklu Devleti", "Anadolu Beylikleri",
      "Beylikten Devlete Osmanlı (1299-1453)",
      "Osmanlı'nın Kuruluşu", "Kuruluş Dönemi Savaşları", "Devletleşme", "İstanbul'un Fethi"
    ],
    "Coğrafya": [
      "Coğrafyanın Doğası", "Mekânsal Bilgi Teknolojileri",
      "Doğal Sistemler ve Süreçler", "Beşerî Sistemler ve Süreçler",
      "Nüfus ve Göç", "Yerleşme",
      "Ekonomik Faaliyetler ve Etkileri", "Afetler ve Sürdürülebilir Çevre"
    ]
  },
  "11. Sınıf": {
    "Matematik": [
      "Veri Toplama ve Düzenleme", "Grafikler", "İstatistiksel Yorumlama",
      "Dörtgenler", "Paralelkenar", "Eşkenar Dörtgen", "Yamuk", "Deltoid", "Dikdörtgen", "Kare",
      "Çokgenler", "Düzgün Çokgenler",
      "Fonksiyonlar", "Trigonometri", "Üstel Fonksiyon", "Logaritma",
      "Fonksiyon İşlemleri", "Bileşke Fonksiyon", "Ters Fonksiyon"
    ],
    "Fizik": [
      "Hareket", "Kuvvet", "Newton'un Hareket Yasaları",
      "Elektrik Alan", "Manyetik Alan", "Elektrik ve Manyetizma",
      "Madde ve Özellikleri", "Maddenin Doğası",
      "Işık", "Aynalar", "Mercekler", "Görme"
    ],
    "Kimya": [
      "Kimyasal Tepkimelerde Enerji", "Tepkime Hızı", "Kimyasal Denge",
      "Madde Çeşitliliği", "Çözünürlük", "Asit-Baz Dengesi",
      "Çevre ve Kaynaklar", "Sürdürülebilirlik"
    ],
    "Biyoloji": [
      "Sinir Sistemi", "Duyu Organları", "Endokrin Sistem",
      "Homeostazi", "Boşaltım Sistemi", "Solunum Sistemi", "Dolaşım Sistemi", "Sindirim Sistemi", "Destek ve Hareket Sistemi"
    ],
    "Türk Dili ve Edebiyatı": [
      "Bir Diyeceğim Var!", "Kültür Yolculuğu", "Yaşamın İzinde",
      "Metin Türleri", "Dil Bilgisi", "Yazım ve Noktalama", "Okuma ve Yazma Becerileri"
    ],
    "Tarih": [
      "Değişen Dünyada Osmanlı Devleti (1683-1789)", "Lale Devri", "Islahatlar",
      "Dönüşüm Sürecinde Osmanlı (1789-1908)", "Osmanlı'da Yenileşme", "Sanayi Devrimi ve Osmanlı",
      "Savaşlar Sarmalında Osmanlı (1908-1918)", "I. Dünya Savaşı", "Mondros Ateşkesi"
    ],
    "Coğrafya": [
      "Coğrafyanın Doğası", "Mekânsal Bilgi Teknolojileri",
      "Doğal Sistemler ve Süreçler", "Beşerî Sistemler ve Süreçler",
      "Ekonomik Faaliyetler ve Etkileri", "Afetler ve Sürdürülebilir Çevre",
      "Küresel Ortam ve Bölgeler"
    ]
  },
  "12. Sınıf": {
    "Matematik": ["Fonksiyonlarda Uygulamalar", "Limit", "Türev", "İntegral", "Diziler", "Logaritma", "Katı Cisimler"],
    "Fizik": ["Çembersel Hareket", "Basit Harmonik Hareket", "Dalgalar", "Atom Fiziği", "Radyoaktivite", "Modern Fizik"],
    "Kimya": ["Kimyasal Tepkimelerde Enerji", "Kimyasal Tepkimelerde Hız", "Kimyasal Denge", "Organik Kimya", "Elektrokimya"],
    "Biyoloji": ["Genden Proteine", "Canlılarda Enerji Dönüşümleri", "Bitki Biyolojisi", "Komünite ve Popülasyon Ekolojisi"],
    "Türk Dili ve Edebiyatı": ["Şiir", "Roman", "Hikâye", "Tiyatro", "Deneme", "Dil Bilgisi"],
    "Tarih": ["Türk İnkılabı", "Atatürk İlkeleri"],
    "Coğrafya": ["Küresel Ortam", "Bölgeler ve Ülkeler", "Türkiye'nin Coğrafi Özellikleri"]
  },

  /* ---------------- Sınav Hazırlık ---------------- */
  "TYT": {
    "Matematik": ["Temel Kavramlar", "Sayı Basamakları", "Bölme ve Bölünebilme", "EBOB-EKOK", "Rasyonel Sayılar", "Ondalık Sayılar", "Basit Eşitsizlikler", "Mutlak Değer", "Üslü Sayılar", "Köklü Sayılar", "Çarpanlara Ayırma", "Oran-Orantı", "Problemler", "Kümeler", "Fonksiyonlar", "Polinomlar", "Permütasyon-Kombinasyon", "Olasılık", "İstatistik", "Üçgenler", "Dörtgenler", "Çember ve Daire", "Katı Cisimler", "Analitik Geometri"],
    "Fizik": ["Fizik Bilimine Giriş", "Madde ve Özellikleri", "Sıvıların Kaldırma Kuvveti", "Basınç", "Isı ve Sıcaklık", "Genleşme", "Hareket", "Kuvvet", "Enerji", "Elektrik", "Manyetizma", "Optik", "Dalgalar"],
    "Kimya": ["Kimya Bilimi", "Atom ve Periyodik Sistem", "Kimyasal Türler Arası Etkileşimler", "Maddenin Halleri", "Doğa ve Kimya", "Karışımlar", "Asitler-Bazlar-Tuzlar", "Kimya Her Yerde"],
    "Biyoloji": ["Canlıların Ortak Özellikleri", "Canlıların Temel Bileşenleri", "Hücre", "Hücre Bölünmeleri", "Kalıtım", "Canlıların Sınıflandırılması", "Ekosistem Ekolojisi", "Güncel Çevre Sorunları"],
    "Türkçe": ["Sözcükte Anlam", "Cümlede Anlam", "Paragraf", "Ses Bilgisi", "Yazım Kuralları", "Noktalama İşaretleri", "Sözcük Türleri", "Cümle Bilgisi", "Anlatım Bozuklukları"],
    "Tarih": ["Tarih ve Zaman", "İlk ve Orta Çağ Uygarlıkları", "İslamiyet Öncesi Türk Tarihi", "İslam Tarihi", "Türk-İslam Devletleri", "Osmanlı Kuruluş-Yükseliş", "Osmanlı Dağılma Dönemi", "Kurtuluş Savaşı", "Atatürk Dönemi İç-Dış Politika", "Atatürk İlkeleri"],
    "Coğrafya": ["Doğa ve İnsan", "Harita Bilgisi", "Dünya'nın Şekli ve Hareketleri", "İklim Bilgisi", "Yer Şekilleri", "Nüfus", "Göç", "Ekonomik Faaliyetler", "Türkiye'nin Coğrafi Özellikleri"]
  },
  "AYT": {
    "Matematik": ["Fonksiyonlar", "Polinomlar", "İkinci Dereceden Denklemler", "Trigonometri", "Logaritma", "Diziler", "Limit", "Türev", "İntegral", "Analitik Geometri", "Çember ve Daire", "Katı Cisimler", "Olasılık"],
    "Fizik": ["Vektörler", "Kuvvet ve Hareket", "Newton'un Hareket Yasaları", "İş-Enerji", "İtme ve Momentum", "Tork", "Elektrik ve Manyetizma", "Dalgalar", "Optik", "Atom ve Modern Fizik"],
    "Kimya": ["Modern Atom Teorisi", "Gazlar", "Çözeltiler", "Kimyasal Tepkimelerde Enerji", "Hız", "Denge", "Asit-Baz", "Çözünürlük", "Organik Kimya", "Elektrokimya"],
    "Biyoloji": ["Sinir ve Endokrin Sistem", "Duyu Organları", "Destek ve Hareket", "Sindirim", "Dolaşım", "Solunum", "Boşaltım", "Üreme", "Genden Proteine", "Komünite ve Popülasyon"],
    "Edebiyat": ["Şiir", "Roman", "Hikâye", "Tiyatro", "Deneme", "Eleştiri", "Edebi Akımlar"],
    "Tarih": ["Osmanlı Tarihi", "Türk İnkılabı", "Çağdaş Türk ve Dünya Tarihi"],
    "Coğrafya": ["Doğal Sistemler", "Beşeri Sistemler", "Küresel Ortam"]
  },

  /* ---------------- Üniversite (başlangıç seti) ---------------- */
  "Üniversite 1": {
    "Matematik I": ["Fonksiyonlar", "Limit", "Süreklilik", "Türev", "Türev Uygulamaları", "İntegral", "İntegral Uygulamaları"],
    "Fizik I": ["Vektörler", "Kinematik", "Newton Yasaları", "İş ve Enerji", "Momentum", "Dönme Hareketi"],
    "Programlama I": ["Algoritma", "Değişkenler", "Koşul Yapıları", "Döngüler", "Fonksiyonlar", "Diziler"]
  },
  "Üniversite 2": {
    "Matematik II": ["Diziler ve Seriler", "Çok Değişkenli Fonksiyonlar", "Kısmi Türev", "Katlı İntegral", "Diferansiyel Denklemler"],
    "Fizik II": ["Elektrik Alan", "Gauss Yasası", "Sığa", "Akım", "Manyetizma", "Faraday Yasası", "Optik"],
    "Veri Yapıları": ["Listeler", "Yığın", "Kuyruk", "Ağaçlar", "Graflar", "Sıralama", "Arama"]
  },

  /* ---------------- Maarif Modeli ---------------- */
  "Maarif 1. Aşama": {
    "Matematik": ["Sayılar ve İşlemler", "Cebir", "Geometri ve Ölçme", "Veri ve İstatistik", "Olasılık", "Fonksiyonlar"],
    "Fizik": ["Fizik Bilimine Giriş", "Madde ve Doğa", "Hareket ve Kuvvet", "Enerji", "Elektrik", "Dalgalar"],
    "Kimya": ["Kimya Bilimi", "Atom", "Etkileşimler", "Maddenin Halleri", "Tepkimeler"],
    "Biyoloji": ["Canlılar ve Yaşam", "Hücre", "Kalıtım", "Ekosistem"],
    "Türk Dili ve Edebiyatı": ["Okuma Kültürü", "Yazma", "Sözlü İletişim", "Metin Türleri"],
    "Tarih": ["Zaman ve Tarih", "İlk Medeniyetler", "Türk Tarihi", "Osmanlı"],
    "Coğrafya": ["Doğal Sistemler", "Beşeri Sistemler", "Küresel Bağlantılar"]
  },
  "Maarif 2. Aşama": {
    "Matematik": ["Fonksiyonlar", "Trigonometri", "Geometri", "Türev", "İntegral", "Olasılık", "Veri Analizi"],
    "Fizik": ["Kuvvet ve Hareket", "Enerji ve Momentum", "Elektrik ve Manyetizma", "Dalgalar", "Modern Fizik"],
    "Kimya": ["Atom ve Periyodik Sistem", "Gazlar", "Çözeltiler", "Denge", "Organik Kimya"],
    "Biyoloji": ["İnsan Fizyolojisi", "Genden Proteine", "Ekosistem ve Sürdürülebilirlik"],
    "Türk Dili ve Edebiyatı": ["Şiir", "Anlatı", "Tiyatro", "Deneme", "Edebi Akımlar"],
    "Tarih": ["Türk-İslam Tarihi", "Osmanlı", "Yakın Çağ", "İnkılap Tarihi"],
    "Coğrafya": ["Doğal ve Beşeri Sistemler", "Türkiye Coğrafyası"]
  }
};