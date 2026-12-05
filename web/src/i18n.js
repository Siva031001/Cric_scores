// Fixed ticker labels in six languages. ONLY these labels are translated —
// team and player names are always shown exactly as typed by the scorer, so
// changing the language never alters match data. A missing key falls back to
// English. (Non-English wording should be reviewed by a native speaker.)

const en = {
  crr: 'CRR', rrr: 'RRR', target: 'TGT', need: 'NEED', balls: 'BALLS', fow: 'FOW', partnership: 'Partnership', eco: 'Eco',
  four: 'FOUR', six: 'SIX', wicket: 'WICKET', out: 'OUT', by: 'by', over: 'OVER', result: 'MATCH RESULT', mom: 'Player of the Match',
  reconnecting: 'Reconnecting…', vs: 'vs', thisOver: 'THIS OVER', batting: 'BATTING', bowling: 'BOWLING', live: 'LIVE',
  innings1: '1st Innings', innings2: '2nd Innings', toWin: 'to win', fifty: 'FIFTY!', hundred: 'CENTURY!', ov: 'ov',
  BOWLED: 'Bowled', CAUGHT: 'Caught', CAUGHT_AND_BOWLED: 'Caught & Bowled', LBW: 'LBW', RUN_OUT: 'Run Out', STUMPED: 'Stumped',
  HIT_WICKET: 'Hit Wicket', HIT_BALL_TWICE: 'Hit the Ball Twice', OBSTRUCTING_FIELD: 'Obstructing the Field', TIMED_OUT: 'Timed Out', RETIRED_OUT: 'Retired Out',
};

const hi = {
  crr: 'रन रेट', rrr: 'आवश्यक रेट', target: 'लक्ष्य', need: 'चाहिए', balls: 'गेंदें', fow: 'विकेट पतन', partnership: 'साझेदारी', eco: 'इकॉनमी',
  four: 'चौका', six: 'छक्का', wicket: 'विकेट', out: 'आउट', by: 'द्वारा', over: 'ओवर', result: 'मैच परिणाम', mom: 'मैन ऑफ द मैच',
  reconnecting: 'दोबारा जुड़ रहा है…', vs: 'बनाम', thisOver: 'इस ओवर में', batting: 'बल्लेबाज़ी', bowling: 'गेंदबाज़ी', live: 'लाइव',
  innings1: 'पहली पारी', innings2: 'दूसरी पारी', toWin: 'जीतने के लिए', fifty: 'अर्धशतक!', hundred: 'शतक!', ov: 'ओवर',
  BOWLED: 'बोल्ड', CAUGHT: 'कैच आउट', CAUGHT_AND_BOWLED: 'कैच एंड बोल्ड', LBW: 'एलबीडब्ल्यू', RUN_OUT: 'रन आउट', STUMPED: 'स्टंप आउट', HIT_WICKET: 'हिट विकेट',
};

const ta = {
  crr: 'ரன் வீதம்', rrr: 'தேவையான வீதம்', target: 'இலக்கு', need: 'தேவை', balls: 'பந்துகள்', fow: 'விக்கெட் வீழ்ச்சி', partnership: 'கூட்டணி', eco: 'எகானமி',
  four: 'பவுண்டரி', six: 'சிக்ஸர்', wicket: 'விக்கெட்', out: 'அவுட்', by: 'பிடித்தவர்', over: 'ஓவர்', result: 'போட்டி முடிவு', mom: 'ஆட்ட நாயகன்',
  reconnecting: 'மீண்டும் இணைக்கிறது…', vs: 'எதிர்', thisOver: 'இந்த ஓவர்', batting: 'பேட்டிங்', bowling: 'பந்துவீச்சு', live: 'நேரலை',
  innings1: 'முதல் இன்னிங்ஸ்', innings2: 'இரண்டாம் இன்னிங்ஸ்', toWin: 'வெற்றிக்கு', fifty: 'அரைசதம்!', hundred: 'சதம்!', ov: 'ஓவர்',
  BOWLED: 'போல்டு', CAUGHT: 'கேட்ச்', CAUGHT_AND_BOWLED: 'கேட்ச் & போல்டு', LBW: 'எல்பிடபிள்யூ', RUN_OUT: 'ரன் அவுட்', STUMPED: 'ஸ்டம்பிங்', HIT_WICKET: 'ஹிட் விக்கெட்',
};

const te = {
  crr: 'రన్ రేట్', rrr: 'అవసరమైన రేట్', target: 'లక్ష్యం', need: 'కావాలి', balls: 'బంతులు', fow: 'వికెట్ల పతనం', partnership: 'భాగస్వామ్యం', eco: 'ఎకానమీ',
  four: 'ఫోర్', six: 'సిక్స్', wicket: 'వికెట్', out: 'అవుట్', by: 'చేత', over: 'ఓవర్', result: 'మ్యాచ్ ఫలితం', mom: 'ప్లేయర్ ఆఫ్ ది మ్యాచ్',
  reconnecting: 'మళ్లీ కనెక్ట్ అవుతోంది…', vs: 'వర్సెస్', thisOver: 'ఈ ఓవర్', batting: 'బ్యాటింగ్', bowling: 'బౌలింగ్', live: 'లైవ్',
  innings1: 'మొదటి ఇన్నింగ్స్', innings2: 'రెండవ ఇన్నింగ్స్', toWin: 'గెలవడానికి', fifty: 'హాఫ్ సెంచరీ!', hundred: 'సెంచరీ!', ov: 'ఓవర్',
  BOWLED: 'బౌల్డ్', CAUGHT: 'క్యాచ్', CAUGHT_AND_BOWLED: 'క్యాచ్ & బౌల్డ్', LBW: 'ఎల్బీడబ్ల్యూ', RUN_OUT: 'రన్ అవుట్', STUMPED: 'స్టంపింగ్', HIT_WICKET: 'హిట్ వికెట్',
};

const kn = {
  crr: 'ರನ್ ರೇಟ್', rrr: 'ಬೇಕಾದ ರೇಟ್', target: 'ಗುರಿ', need: 'ಬೇಕು', balls: 'ಎಸೆತಗಳು', fow: 'ವಿಕೆಟ್ ಪತನ', partnership: 'ಜೊತೆಯಾಟ', eco: 'ಎಕಾನಮಿ',
  four: 'ಬೌಂಡರಿ', six: 'ಸಿಕ್ಸರ್', wicket: 'ವಿಕೆಟ್', out: 'ಔಟ್', by: 'ಹಿಡಿದವರು', over: 'ಓವರ್', result: 'ಪಂದ್ಯದ ಫಲಿತಾಂಶ', mom: 'ಪಂದ್ಯಶ್ರೇಷ್ಠ',
  reconnecting: 'ಮರುಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…', vs: 'ವಿರುದ್ಧ', thisOver: 'ಈ ಓವರ್', batting: 'ಬ್ಯಾಟಿಂಗ್', bowling: 'ಬೌಲಿಂಗ್', live: 'ಲೈವ್',
  innings1: 'ಮೊದಲ ಇನ್ನಿಂಗ್ಸ್', innings2: 'ಎರಡನೇ ಇನ್ನಿಂಗ್ಸ್', toWin: 'ಗೆಲ್ಲಲು', fifty: 'ಅರ್ಧಶತಕ!', hundred: 'ಶತಕ!', ov: 'ಓವರ್',
  BOWLED: 'ಬೌಲ್ಡ್', CAUGHT: 'ಕ್ಯಾಚ್', CAUGHT_AND_BOWLED: 'ಕ್ಯಾಚ್ & ಬೌಲ್ಡ್', LBW: 'ಎಲ್‌ಬಿಡಬ್ಲ್ಯು', RUN_OUT: 'ರನ್ ಔಟ್', STUMPED: 'ಸ್ಟಂಪ್', HIT_WICKET: 'ಹಿಟ್ ವಿಕೆಟ್',
};

const ml = {
  crr: 'റൺ റേറ്റ്', rrr: 'വേണ്ട റേറ്റ്', target: 'ലക്ഷ്യം', need: 'വേണം', balls: 'പന്തുകൾ', fow: 'വിക്കറ്റ് വീഴ്ച', partnership: 'കൂട്ടുകെട്ട്', eco: 'ഇക്കണോമി',
  four: 'ബൗണ്ടറി', six: 'സിക്സ്', wicket: 'വിക്കറ്റ്', out: 'ഔട്ട്', by: 'ക്യാച്ച്', over: 'ഓവർ', result: 'മത്സര ഫലം', mom: 'കളിയിലെ താരം',
  reconnecting: 'വീണ്ടും ബന്ധിപ്പിക്കുന്നു…', vs: 'എതിരെ', thisOver: 'ഈ ഓവർ', batting: 'ബാറ്റിംഗ്', bowling: 'ബൗളിംഗ്', live: 'ലൈവ്',
  innings1: 'ഒന്നാം ഇന്നിംഗ്സ്', innings2: 'രണ്ടാം ഇന്നിംഗ്സ്', toWin: 'ജയിക്കാൻ', fifty: 'അർധസെഞ്ച്വറി!', hundred: 'സെഞ്ച്വറി!', ov: 'ഓവർ',
  BOWLED: 'ബോൾഡ്', CAUGHT: 'ക്യാച്ച്', CAUGHT_AND_BOWLED: 'ക്യാച്ച് & ബോൾഡ്', LBW: 'എൽബിഡബ്ല്യു', RUN_OUT: 'റൺ ഔട്ട്', STUMPED: 'സ്റ്റമ്പ്ഡ്', HIT_WICKET: 'ഹിറ്റ് വിക്കറ്റ്',
};

export const LANGUAGES = [
  { id: 'en', name: 'English', dict: en },
  { id: 'hi', name: 'हिन्दी (Hindi)', dict: hi },
  { id: 'ta', name: 'தமிழ் (Tamil)', dict: ta },
  { id: 'te', name: 'తెలుగు (Telugu)', dict: te },
  { id: 'kn', name: 'ಕನ್ನಡ (Kannada)', dict: kn },
  { id: 'ml', name: 'മലയാളം (Malayalam)', dict: ml },
];

/** Returns t(key): the label in the chosen language, else English, else the key. */
export const makeT = (lang) => {
  const dict = LANGUAGES.find((l) => l.id === lang)?.dict ?? en;
  return (key) => dict[key] ?? en[key] ?? key;
};
