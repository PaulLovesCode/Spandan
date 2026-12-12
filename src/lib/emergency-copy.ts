/**
 * Emergency copy. The English sentence is fixed by docs/COMPLIANCE.md §3 and is
 * reproduced verbatim; do not edit it here without editing the compliance doc.
 * Translations are marked draft until a native translator and a clinician sign
 * them off (COMPLIANCE.md C4).
 */
export const LAUNCH_LOCALES = ['en', 'hi', 'bn', 'ta', 'te', 'mr'] as const
export type LaunchLocale = (typeof LAUNCH_LOCALES)[number]

export type EmergencyCopy = {
  title: string
  message: string
  call: string
  acknowledge: string
}

export const EMERGENCY_COPY: Record<LaunchLocale, EmergencyCopy> = {
  en: {
    title: 'Possible emergency',
    message:
      "Possible emergency. Call 108 or go to the nearest emergency department now. Do not wait for a doctor's appointment.",
    call: 'Call 108',
    acknowledge: 'I understand',
  },
  hi: {
    title: 'संभावित आपातकाल',
    message:
      'संभावित आपातकाल। अभी 108 पर कॉल करें या नज़दीकी आपातकालीन विभाग जाएँ। डॉक्टर के अपॉइंटमेंट का इंतज़ार न करें।',
    call: '108 पर कॉल करें',
    acknowledge: 'मैं समझ गया/गई हूँ',
  },
  bn: {
    title: 'সম্ভাব্য জরুরি অবস্থা',
    message:
      'সম্ভাব্য জরুরি অবস্থা। এখনই 108-এ কল করুন বা নিকটতম জরুরি বিভাগে যান। ডাক্তারের অ্যাপয়েন্টমেন্টের জন্য অপেক্ষা করবেন না।',
    call: '108-এ কল করুন',
    acknowledge: 'আমি বুঝেছি',
  },
  ta: {
    title: 'சாத்தியமான அவசரநிலை',
    message:
      'சாத்தியமான அவசரநிலை. இப்போதே 108-ஐ அழைக்கவும் அல்லது அருகிலுள்ள அவசர சிகிச்சைப் பிரிவுக்குச் செல்லவும். மருத்துவர் சந்திப்புக்காகக் காத்திருக்க வேண்டாம்.',
    call: '108-ஐ அழைக்கவும்',
    acknowledge: 'புரிந்தது',
  },
  te: {
    title: 'సంభావ్య అత్యవసర పరిస్థితి',
    message:
      'సంభావ్య అత్యవసర పరిస్థితి. ఇప్పుడే 108కి కాల్ చేయండి లేదా సమీపంలోని అత్యవసర విభాగానికి వెళ్లండి. వైద్యుని అపాయింట్మెంట్ కోసం వేచి ఉండకండి.',
    call: '108కి కాల్ చేయండి',
    acknowledge: 'అర్థమైంది',
  },
  mr: {
    title: 'संभाव्य आपत्काल',
    message:
      'संभाव्य आपत्काल. आत्ताच 108 वर कॉल करा किंवा जवळच्या आपत्कालीन विभागात जा. डॉक्टरांच्या भेटीची वाट पाहू नका.',
    call: '108 वर कॉल करा',
    acknowledge: 'मला समजले',
  },
}

/** Non-English copy is a draft until COMPLIANCE.md C4 is signed off. */
export const EMERGENCY_COPY_REVIEW: Record<LaunchLocale, 'approved' | 'draft'> = {
  en: 'approved',
  hi: 'draft',
  bn: 'draft',
  ta: 'draft',
  te: 'draft',
  mr: 'draft',
}

export function emergencyCopy(locale: string): EmergencyCopy & { locale: LaunchLocale } {
  const key = LAUNCH_LOCALES.includes(locale as LaunchLocale) ? (locale as LaunchLocale) : 'en'
  return { ...EMERGENCY_COPY[key], locale: key }
}
