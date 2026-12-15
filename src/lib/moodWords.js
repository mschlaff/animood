// Vocabulary used to read a mood out of whatever someone types into the cloud bubble.
//
// - Single words match whole words. Words of 5+ letters also match longer forms that
//   start with them ("exhaust" -> exhausted, exhausting), so list the root once.
// - Phrases (anything with a space) match as written, anywhere in the text.
// - A word right after "not", "don't", "never"... is ignored, so "not happy" doesn't
//   count as hopeful. Common negated phrases ("not okay") are listed explicitly instead.

export const MOOD_WORDS = {
  calm: {
    words: [
      'calm', 'relax', 'quiet', 'tired', 'peace', 'peaceful', 'slow', 'chill', 'chilled', 'chilling', 'sleepy',
      'unwind', 'gentle', 'drained', 'exhaust', 'weary', 'fatigue', 'burnt', 'burned', 'overwhelm', 'stress',
      'stressed', 'anxious', 'anxiety', 'nervous', 'frazzled', 'overstimulated', 'frazzle', 'serene', 'serenity',
      'tranquil', 'still', 'stillness', 'mellow', 'laid', 'lazy', 'zen', 'meditative', 'mindful', 'breathe',
      'breather', 'rest', 'restful', 'recharge', 'decompress', 'soothe', 'soothing', 'healing', 'heal', 'easy',
      'easygoing', 'lowkey', 'slowpaced', 'unhurried', 'sleep', 'insomnia', 'nap', 'bedtime', 'lullaby', 'hush',
      'ambient', 'drowsy', 'yawn', 'zoned', 'spent', 'wiped', 'pooped', 'beat', 'quietly', 'balanced', 'grounded',
      'centered', 'content', 'settled', 'steady', 'breezy', 'leisurely', 'unplug', 'detox', 'iyashikei',
    ],
    phrases: [
      'calm down', 'wind down', 'winding down', 'slow down', 'need a break', 'need rest', 'long day', 'long week',
      'rough day', 'too much', 'take it easy', 'low energy', 'low key', 'laid back', 'zone out', 'zoning out',
      'background noise', 'something slow', 'nothing heavy', 'not too heavy', 'easy watch', 'easy to watch',
      'fall asleep', 'falling asleep', 'cant sleep', 'can\'t sleep', 'brain dead', 'brain fried', 'burnt out',
      'burned out', 'peace and quiet', 'me time', 'self care', 'just vibe', 'just vibing', 'turn my brain off',
      'turn off my brain', 'healing anime', 'slice of life',
    ],
  },

  energetic: {
    words: [
      'energetic', 'energy', 'energized', 'hyped', 'hype', 'excited', 'exciting', 'pumped', 'restless',
      'motivated', 'motivation', 'amped', 'wired', 'buzzing', 'buzzed', 'bouncy', 'hyper', 'zoomies', 'lively',
      'upbeat', 'peppy', 'perky', 'vibrant', 'active', 'awake', 'alert', 'caffeinated', 'coffee', 'sugar',
      'party', 'partying', 'dance', 'dancing', 'fun', 'funny', 'silly', 'goofy', 'laugh', 'laughing', 'lol', 'lmao',
      'giggle', 'chaotic', 'chaos', 'crazy', 'wild', 'rowdy', 'loud', 'playful', 'cheerful', 'cheery', 'jolly',
      'bubbly', 'sporty', 'sports', 'workout', 'gym', 'training', 'competitive', 'compete', 'victory', 'winning',
      'champion', 'shonen', 'shounen', 'fights', 'fighting', 'battle', 'battles', 'action', 'explosive', 'fast',
      'speed', 'racing', 'zippy', 'spirited', 'eager', 'enthusiastic', 'stoked', 'thrilled', 'giddy', 'jazzed',
      'fired', 'unstoppable', 'determined', 'driven', 'productive', 'bored', 'boredom', 'fidgety', 'antsy',
    ],
    phrases: [
      'fired up', 'full of energy', 'lots of energy', 'cant sit still', 'can\'t sit still', 'ready to go',
      'lets go', 'let\'s go', 'make me laugh', 'need a laugh', 'something fun', 'something funny', 'feel good',
      'good vibes', 'hype me up', 'get hyped', 'pump me up', 'big fights', 'cool fights', 'epic fights',
      'fight scenes', 'adrenaline rush', 'on fire', 'in the zone', 'game day', 'pre game', 'sports anime',
      'need motivation', 'need to be motivated', 'nothing to do', 'so bored',
    ],
  },

  nostalgic: {
    words: [
      'nostalgic', 'nostalgia', 'childhood', 'memories', 'memory', 'remember', 'remembering', 'reminisce',
      'reminiscing', 'homesick', 'home', 'hometown', 'wistful', 'yearning', 'yearn', 'longing', 'sentimental',
      'retro', 'vintage', 'classic', 'classics', 'oldschool', 'throwback', 'tbt', 'kid', 'kids', 'young',
      'younger', 'youth', 'school', 'highschool', 'summer', 'summers', 'vacation', 'grandma', 'grandpa',
      'grandparents', 'family', 'parents', 'siblings', 'friends', 'friendship', 'reunion', 'graduation',
      'graduate', 'graduating', 'growing', 'grownup', 'adulthood', 'aging', 'past', 'yesterday', 'decades',
      'nineties', '90s', '2000s', 'vhs', 'cartoons', 'saturday', 'photos', 'photo', 'scrapbook', 'letters',
      'diary', 'journal', 'old', 'olden', 'bygone', 'faded', 'fondly', 'fond', 'sepia', 'autumn', 'fall', 'cicadas',
      'fireworks', 'festival', 'rewatch', 'rewatching', 'comfort', 'familiar', 'reflective', 'reflect', 'pensive',
    ],
    phrases: [
      'old days', 'good old days', 'back then', 'back in the day', 'when i was a kid', 'when i was young',
      'when i was little', 'growing up', 'miss home', 'miss my', 'i miss', 'missing home', 'missing someone',
      'missing my', 'old friends', 'old times', 'simpler times', 'high school', 'middle school', 'summer break',
      'summer vacation', 'end of summer', 'coming of age', 'time flies', 'years ago', 'used to', 'take me back',
      'takes me back', 'like i used to', 'feel young', 'school days', 'first love', 'saturday morning',
      'old anime', 'older anime', 'classic anime', 'retro anime', 'looking back',
    ],
  },

  melancholy: {
    words: [
      'melancholy', 'melancholic', 'sad', 'sadness', 'saddest', 'blue', 'down', 'lonely', 'loneliness', 'alone',
      'isolated', 'cry', 'crying', 'cried', 'tears', 'teary', 'tearjerker', 'sob', 'sobbing', 'weep', 'bittersweet',
      'heartbroken', 'heartbreak', 'broken', 'brokenhearted', 'grief', 'grieving', 'griev', 'mourning', 'loss',
      'lost', 'low', 'gloomy', 'gloom', 'glum', 'somber', 'sombre', 'sorrow', 'sorrowful', 'depressed', 'depressing',
      'down', 'bummed', 'upset', 'hurt', 'hurting', 'aching', 'ache', 'empty', 'emptiness', 'numb', 'hollow', 'heavy',
      'rain', 'rainy', 'grey', 'gray', 'overcast', 'dreary', 'moody', 'emo', 'emotional', 'feelings', 'feels',
      'tragic', 'tragedy', 'miserable', 'misery', 'unhappy', 'hopeless', 'despair', 'regret', 'regrets', 'sorry',
      'disappointed', 'rejected', 'rejection', 'dumped', 'breakup', 'divorce', 'goodbye', 'farewell', 'funeral',
      'missing', 'pining', 'forlorn', 'wistful', 'blah', 'meh', 'sigh', 'dejected', 'downcast', 'crushed', 'devastated',
    ],
    phrases: [
      'not okay', 'not ok', 'not good', 'not great', 'not happy', 'not doing well', 'not feeling great',
      'feeling down', 'feel down', 'feeling low', 'feel low', 'bad day', 'bad week', 'rough week', 'hard day',
      'hard time', 'tough day', 'tough time', 'want to cry', 'wanna cry', 'need a cry', 'good cry', 'ugly cry',
      'make me cry', 'heart hurts', 'broke up', 'break up', 'got dumped', 'left me', 'passed away', 'lost someone',
      'by myself', 'on my own', 'no one', 'nobody', 'all alone', 'in my feelings', 'in my feels', 'down in the dumps',
      'under the weather', 'rainy day', 'something sad', 'sad anime', 'emotional damage', 'gut punch',
      'rip my heart out', 'tear my heart out', 'feel something', 'let it out',
    ],
  },

  hopeful: {
    words: [
      'hopeful', 'hope', 'hoping', 'happy', 'happiness', 'joy', 'joyful', 'glad', 'optimistic', 'optimism',
      'inspired', 'inspiring', 'inspiration', 'uplifted', 'uplifting', 'bright', 'positive', 'grateful', 'gratitude',
      'thankful', 'blessed', 'lucky', 'proud', 'confident', 'brave', 'courage', 'courageous', 'strong', 'stronger',
      'resilient', 'healing', 'better', 'improving', 'growth', 'grow', 'progress', 'fresh', 'renewed', 'new',
      'beginning', 'beginnings', 'start', 'restart', 'spring', 'sunny', 'sunshine', 'sunrise', 'dawn', 'morning',
      'light', 'warmhearted', 'heartwarming', 'wholesome', 'sweet', 'kind', 'kindness', 'encouraged', 'encouraging',
      'believe', 'faith', 'dream', 'dreams', 'ambitious', 'ambition', 'adventure', 'adventurous', 'journey', 'quest',
      'explore', 'exploring', 'freedom', 'free', 'peaceful', 'relieved', 'relief', 'excited', 'promising', 'wish',
      'wishing', 'cheerful', 'smile', 'smiling', 'content', 'satisfied', 'accomplished', 'triumphant', 'underdog',
      'comeback', 'overcome', 'overcoming', 'perseverance', 'persevere',
    ],
    phrases: [
      'good day', 'great day', 'good mood', 'great mood', 'feeling good', 'feel good', 'feeling better',
      'getting better', 'new start', 'fresh start', 'new chapter', 'new job', 'new year', 'things are looking up',
      'looking up', 'on the mend', 'turning a corner', 'cheer me up', 'cheer up', 'pick me up', 'lift my spirits',
      'restore my faith', 'faith in humanity', 'need hope', 'need some hope', 'need inspiration', 'something uplifting',
      'something hopeful', 'happy ending', 'underdog story', 'never give up', 'dont give up', 'don\'t give up',
      'chase my dreams', 'follow my dreams', 'go on an adventure', 'big adventure', 'feel alive', 'proud of myself',
    ],
  },

  intense: {
    words: [
      'intense', 'intensity', 'thrill', 'thriller', 'thrilling', 'edge', 'edgy', 'tense', 'tension', 'adrenaline',
      'gripping', 'dark', 'darker', 'angry', 'anger', 'mad', 'furious', 'fury', 'rage', 'raging', 'pissed', 'livid',
      'frustrated', 'frustration', 'annoyed', 'irritated', 'bitter', 'vengeful', 'revenge', 'vengeance', 'brutal',
      'gritty', 'grim', 'grimdark', 'violent', 'bloody', 'gore', 'gory', 'savage', 'ruthless', 'merciless', 'heavy',
      'serious', 'mature', 'psychological', 'mindgame', 'mindgames', 'twisted', 'twist', 'twists', 'mindbending',
      'mindblowing', 'suspense', 'suspenseful', 'mystery', 'mysterious', 'detective', 'crime', 'murder', 'killer',
      'conspiracy', 'paranoid', 'paranoia', 'scary', 'creepy', 'eerie', 'unsettling', 'disturbing', 'haunting',
      'horror', 'dread', 'chilling', 'nailbiting', 'nailbiter', 'heartpounding', 'explosive', 'war', 'warfare',
      'survival', 'deathgame', 'villain', 'antihero', 'chaotic', 'stakes', 'cerebral', 'complex', 'philosophical',
      'existential', 'nihilistic', 'restless', 'wound', 'fierce', 'powerful', 'epic', 'hype', 'obsessed', 'hooked',
      'bingeable', 'binge', 'bingeing', 'binging',
    ],
    phrases: [
      'on edge', 'edge of my seat', 'edge of your seat', 'high stakes', 'mind games', 'mind blown', 'blow my mind',
      'mess with my head', 'mind bending', 'plot twist', 'plot twists', 'dark stuff', 'something dark',
      'something intense', 'something serious', 'get my blood pumping', 'heart pounding', 'nail biting',
      'cant stop watching', 'can\'t stop watching', 'all nighter', 'all night', 'one more episode', 'need to vent',
      'want to scream', 'wanna scream', 'so angry', 'so mad', 'fed up', 'had enough', 'blow off steam',
      'let off steam', 'punch something', 'death game', 'battle royale', 'life or death', 'no holding back',
      'keep me guessing', 'make me think',
    ],
  },

  cozy: {
    words: [
      'cozy', 'cosy', 'coziness', 'warm', 'warmth', 'comfort', 'comforting', 'comfy', 'rainy', 'blanket', 'blankets',
      'tea', 'cocoa', 'chocolate', 'coffee', 'latte', 'soup', 'baking', 'bake', 'cooking', 'cook', 'food', 'snacks',
      'snack', 'ramen', 'cafe', 'bakery', 'soft', 'wholesome', 'cute', 'adorable', 'sweet', 'fluffy', 'fluff',
      'cuddly', 'cuddle', 'cuddling', 'snuggle', 'snuggly', 'hug', 'hugs', 'pillow', 'pillows', 'pajamas', 'pjs',
      'sweater', 'hoodie', 'socks', 'fireplace', 'candle', 'candles', 'winter', 'snow', 'snowy', 'cold', 'chilly',
      'storm', 'thunderstorm', 'drizzle', 'autumn', 'fall', 'sunday', 'weekend', 'homebody', 'indoors', 'inside',
      'couch', 'sofa', 'bed', 'nest', 'hygge', 'cat', 'cats', 'kitten', 'dog', 'dogs', 'puppy', 'pets', 'animals',
      'gardening', 'garden', 'plants', 'countryside', 'village', 'rural', 'farm', 'camping', 'campfire', 'picnic',
      'gentle', 'heartwarming', 'pleasant', 'homey', 'homely', 'domestic', 'family', 'found', 'sick', 'flu', 'cold',
      'stayhome', 'introvert', 'lazy',
    ],
    phrases: [
      'stay in', 'staying in', 'stay home', 'staying home', 'night in', 'lazy day', 'lazy sunday', 'rainy day',
      'rainy night', 'snow day', 'sick day', 'home sick', 'under a blanket', 'curled up', 'curl up', 'tucked in',
      'hot chocolate', 'hot cocoa', 'cup of tea', 'something cute', 'something wholesome', 'something sweet',
      'comfort show', 'comfort anime', 'comfort food', 'feel safe', 'feeling safe', 'warm fuzzy', 'warm and fuzzy',
      'warm hug', 'need a hug', 'found family', 'cooking anime', 'food anime', 'slice of life', 'cute girls',
      'doing cute things', 'low stakes', 'no drama', 'nothing bad happens',
    ],
  },

  dreamy: {
    words: [
      'dreamy', 'dream', 'dreaming', 'daydream', 'daydreaming', 'whimsical', 'whimsy', 'magical', 'magic', 'surreal',
      'floaty', 'floating', 'ethereal', 'wonder', 'wonderful', 'wondrous', 'enchanted', 'enchanting', 'fairytale',
      'fairy', 'fantasy', 'fantastical', 'mystical', 'mythical', 'otherworldly', 'celestial', 'cosmic', 'space',
      'stars', 'starry', 'stargazing', 'galaxy', 'moon', 'moonlight', 'moonlit', 'night', 'midnight', 'twilight',
      'sky', 'skies', 'clouds', 'cloudy', 'sunset', 'pastel', 'aesthetic', 'beautiful', 'beauty', 'gorgeous',
      'stunning', 'artsy', 'artistic', 'visual', 'visuals', 'atmospheric', 'atmosphere', 'abstract', 'poetic',
      'lyrical', 'romantic', 'romance', 'love', 'lovesick', 'crush', 'smitten', 'butterflies', 'swoon', 'yearning',
      'longing', 'imaginative', 'imagination', 'creative', 'curious', 'curiosity', 'spirits', 'spirit', 'ghibli',
      'isekai', 'escape', 'escapism', 'escapist', 'faraway', 'distant', 'drifting', 'drift', 'hazy', 'haze', 'foggy',
      'fog', 'mist', 'misty', 'spacey', 'spaced', 'zoned', 'trippy', 'psychedelic', 'hypnotic', 'mesmerizing',
      'serene', 'avant', 'arthouse', 'strange', 'weird', 'quirky', 'unusual', 'odd',
    ],
    phrases: [
      'head in the clouds', 'lost in thought', 'another world', 'other world', 'different world', 'far away',
      'get away', 'getaway', 'want to escape', 'wanna escape', 'need to escape', 'escape reality', 'away from reality',
      'live in a dream', 'in a dream', 'like a dream', 'fever dream', 'starry night', 'late night', 'up late',
      '3am', '2am', 'pretty animation', 'beautiful animation', 'gorgeous art', 'art style', 'something beautiful',
      'something magical', 'something different', 'something weird', 'something strange', 'in love', 'falling in love',
      'have a crush', 'love story', 'slow burn', 'magic system', 'fairy tale', 'outer space',
    ],
  },
};

const NEGATORS = new Set([
  'not', 'no', 'never', 'dont', 'didnt', 'doesnt', 'isnt', 'arent', 'wasnt', 'werent', 'cant', 'cannot', 'wont',
  'hardly', 'barely', 'without', 'less', 'nothing', 'neither', 'nor', 'aint',
]);

const STEM_MIN = 5;

function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'/g, '') // don't -> dont, can't -> cant
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordMatches(token, word) {
  if (token === word) return true;
  if (word.length >= STEM_MIN) return token.startsWith(word);
  // short words: allow simple plurals/verb forms only (sad -> sads? no; cry -> crys/crying)
  return token === `${word}s` || token === `${word}es` || token === `${word}ing` || token === `${word}ed`;
}

// Pre-normalise phrases once (strip apostrophes the same way the input is).
const COMPILED = Object.fromEntries(
  Object.entries(MOOD_WORDS).map(([id, { words, phrases }]) => [
    id,
    {
      words: [...new Set(words.map(normalize).filter(Boolean))],
      phrases: [...new Set(phrases.map(normalize).filter(Boolean))],
    },
  ]),
);

/**
 * Score each mood id for a piece of free text.
 * Label/id mention = 3, phrase = 2, word = 1. Negated words are skipped.
 * Returns { [moodId]: score } for moods with a score above zero.
 */
export function scoreMoodText(text, moodIds) {
  const norm = normalize(text);
  if (!norm) return {};
  const padded = ` ${norm} `;
  const tokens = norm.split(' ');
  const negated = tokens.map((_, i) => tokens.slice(Math.max(0, i - 3), i).some((t) => NEGATORS.has(t)));

  const scores = {};
  for (const id of moodIds) {
    const vocab = COMPILED[id];
    if (!vocab) continue;
    let score = 0;
    const phraseHits = new Set();

    for (const phrase of vocab.phrases) {
      if (padded.includes(` ${phrase} `)) {
        score += 2;
        phrase.split(' ').forEach((w) => phraseHits.add(w));
      }
    }

    tokens.forEach((token, i) => {
      if (phraseHits.has(token)) return; // already counted inside a phrase
      if (token === id) {
        if (!negated[i]) score += 3;
        return;
      }
      if (negated[i]) return;
      if (vocab.words.some((w) => wordMatches(token, w))) score += 1;
    });

    if (score > 0) scores[id] = score;
  }
  return scores;
}
