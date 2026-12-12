import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  grammarExercises,
  learningQuestions,
  platformSettings,
  vocabularyItems,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed() {
  const defaultSettings = [
    { key: 'usd_to_pkr_rate', value: '278.5' },
    { key: 'payment_bank_name', value: 'Meezan Bank Limited' },
    { key: 'payment_account_title', value: 'IELTS Speaking AI Studio' },
    { key: 'payment_account_number', value: 'PK42MEZN0002190104829104' },
    { key: 'payment_easypaisa', value: '0300-5550192' },
    { key: 'payment_jazzcash', value: '0312-5550192' },
    {
      key: 'payment_instructions',
      value:
        'Send the exact plan amount via Bank Transfer, Easypaisa, or JazzCash. Enter your transaction reference ID and upload a clear receipt screenshot. Premium access activates after Owner Admin verification.',
    },
  ];

  for (const s of defaultSettings) {
    await db
      .insert(platformSettings)
      .values(s)
      .onConflictDoNothing({ target: platformSettings.key });
  }

  const [{ count: qCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(learningQuestions);

  if (qCount === 0) {
    await db.insert(learningQuestions).values([
      {
        part: 1,
        topic: 'Hometown & Living',
        prompt: 'What do you appreciate most about the neighbourhood where you currently live?',
        bulletPointsJson: null,
        followUpsJson: [
          'Has your neighbourhood changed noticeably over the last few years?',
          'Would you prefer to live in a quieter suburb or a bustling city centre in the future?',
        ],
        sampleBand7:
          'What I like most about my neighbourhood is how walkable it is. Most daily necessities like groceries, a library, and public parks are within ten minutes on foot, which makes day-to-day life quite convenient.',
        sampleBand85:
          'What genuinely stands out about my neighbourhood is its balance between urban convenience and calm residential streets. Having tree-lined footpaths alongside reliable transit links creates a strong sense of community without feeling overwhelmingly congested.',
        keyVocabularyJson: ['walkable', 'residential', 'urban convenience', 'congested', 'sense of community'],
      },
      {
        part: 1,
        topic: 'Work & Study',
        prompt: 'What part of your daily work or academic routine do you find most engaging?',
        bulletPointsJson: null,
        followUpsJson: [
          'Do you prefer working independently or collaborating in small teams?',
          'How do you organize your schedule when deadlines overlap?',
        ],
        sampleBand7:
          'I enjoy solving practical problems during team discussions. When everyone brings different perspectives, we usually reach better decisions faster than working alone.',
        sampleBand85:
          'The most stimulating aspect of my routine is translating complex analytical concepts into tangible outcomes. Collaborating with peers often sparks unexpected insights that wouldn’t surface in solitary study.',
        keyVocabularyJson: ['stimulating', 'tangible outcomes', 'solitary', 'spark insights', 'collaborate'],
      },
      {
        part: 1,
        topic: 'Technology & Habits',
        prompt: 'How has your use of digital devices changed compared to five years ago?',
        bulletPointsJson: null,
        followUpsJson: [
          'Are there times when you intentionally disconnect from screens?',
          'Which everyday app would be hardest for you to give up?',
        ],
        sampleBand7:
          'Five years ago I mostly used my phone for social media and messaging, whereas now I rely on it for navigation, banking, and studying English on the go.',
        sampleBand85:
          'My relationship with technology has shifted from passive entertainment toward deliberate productivity. While I now depend on cloud tools for research and scheduling, I also enforce strict screen-free windows in the evening to protect my focus.',
        keyVocabularyJson: ['passive entertainment', 'deliberate', 'rely on', 'screen-free', 'protect focus'],
      },
      {
        part: 1,
        topic: 'Reading & Media',
        prompt: 'Do you prefer reading printed books or digital articles when learning something new?',
        bulletPointsJson: null,
        followUpsJson: [
          'Did you read different types of books as a child?',
          'Do podcasts or audiobooks count as reading in your view?',
        ],
        sampleBand7:
          'For quick research I read online articles, because searching is effortless. However, for deeper topics I still prefer printed books since they help me concentrate without notifications.',
        sampleBand85:
          'It largely depends on the depth of comprehension required. Digital formats excel for rapid cross-referencing, yet physical print provides a tactile continuity that helps me retain dense arguments far more effectively.',
        keyVocabularyJson: ['cross-referencing', 'tactile', 'retain', 'comprehension', 'effortless'],
      },
      {
        part: 2,
        topic: 'Memorable Learning Experience',
        prompt: 'Describe a skill you learned outside of a traditional classroom.',
        bulletPointsJson: [
          'What the skill was and when you learned it',
          'How you went about practicing it',
          'What obstacles you encountered along the way',
          'And explain why this skill remains valuable to you today',
        ],
        followUpsJson: [
          'Was it difficult to stay motivated without a formal teacher?',
        ],
        sampleBand7:
          'Two years ago I taught myself basic audio editing so I could record clearer presentations. At first the software looked intimidating, so I followed short tutorials every weekend and practiced on sample clips. The hardest part was balancing background noise without distorting the voice. Today I still use those skills whenever I prepare university seminars.',
        sampleBand85:
          'Roughly two years ago, I decided to teach myself public speaking and structured argumentation outside any formal curriculum. I joined a local weekend debating circle and recorded my own practice speeches to critique my pacing and filler words. Initially, hearing my own voice made me hyper-conscious, and I struggled to pause naturally instead of rushing through points. Over several months, deliberate self-review transformed my delivery. That experience remains invaluable because it equipped me to present complex proposals with poise under pressure.',
        keyVocabularyJson: ['structured argumentation', 'deliberate self-review', 'pacing', 'poise under pressure', 'invaluable'],
      },
      {
        part: 2,
        topic: 'Environment & Urban Spaces',
        prompt: 'Describe a public park, garden, or natural space in your city that you enjoy visiting.',
        bulletPointsJson: [
          'Where this place is located',
          'What it looks like and what facilities it offers',
          'How often you go there and what you do',
          'And explain why this place is important for local residents',
        ],
        followUpsJson: ['Do you think the city invests enough in maintaining green spaces?'],
        sampleBand7:
          'One of my favourite places is the botanical park near the old riverfront. It has shaded walking trails, a small lake, and open lawns where families gather on weekends. I go there twice a week for evening walks because the air feels much fresher than on the main roads.',
        sampleBand85:
          'A sanctuary I visit regularly is the terraced botanical reserve overlooking the city’s eastern canal. Designed around native flora and permeable stone paths, it absorbs urban noise almost instantly as you step inside. I usually stroll there at dusk to decompress after study sessions. For residents living in high-density apartments, that reserve serves as a vital communal lung that fosters both physical wellbeing and social cohesion.',
        keyVocabularyJson: ['sanctuary', 'native flora', 'decompress', 'high-density', 'social cohesion'],
      },
      {
        part: 2,
        topic: 'Innovation & Everyday Design',
        prompt: 'Describe an item of technology or design you own that has made your life noticeably easier.',
        bulletPointsJson: [
          'What the item is and when you acquired it',
          'How you use it in your daily routine',
          'How it compares to older alternatives',
          'And explain why you would recommend it to others',
        ],
        followUpsJson: ['Do you think people replace devices too frequently today?'],
        sampleBand7:
          'An item I rely on daily is my noise-cancelling headphones. I bought them before starting exam preparation last year. Compared to standard earphones, they block out traffic and café chatter, letting me focus anywhere.',
        sampleBand85:
          'An unassuming piece of equipment that has profoundly improved my productivity is an e-ink note-taking tablet I acquired eighteen months ago. Unlike conventional backlit tablets that invite constant multitasking, its distraction-free monochrome display mimics paper while keeping hundreds of annotated PDFs searchable in one slim folio.',
        keyVocabularyJson: ['unassuming', 'profoundly', 'distraction-free', 'annotated', 'multitasking'],
      },
      {
        part: 3,
        topic: 'Environment & Urban Policy',
        prompt: 'Should municipal governments prioritize expanding public transit over widening highways?',
        bulletPointsJson: null,
        followUpsJson: [
          'Why are commuters sometimes reluctant to switch from private cars to buses or trains?',
          'How might remote work change urban infrastructure planning over the next twenty years?',
        ],
        sampleBand7:
          'Yes, investing in trains and buses moves far more people efficiently. Widening highways often attracts even more cars, so traffic congestion returns within a few years.',
        sampleBand85:
          'In almost every rapidly growing city, prioritizing mass transit delivers a far higher long-term return than road expansion. Transport economists frequently point to induced demand: adding lanes temporarily eases bottlenecks but ultimately encourages car dependency, whereas reliable rail corridors reshape land use sustainably.',
        keyVocabularyJson: ['induced demand', 'mass transit', 'car dependency', 'bottlenecks', 'sustainably'],
      },
      {
        part: 3,
        topic: 'Education & Lifelong Learning',
        prompt: 'How do self-directed online courses compare with traditional university degrees in preparing people for modern careers?',
        bulletPointsJson: null,
        followUpsJson: [
          'What kinds of subjects still require hands-on, in-person instruction?',
          'How should employers evaluate candidates who hold non-traditional credentials?',
        ],
        sampleBand7:
          'Online courses are great for learning specific software or technical skills quickly, while universities provide broader foundational theory, mentorship, and peer networks that take years to build.',
        sampleBand85:
          'The two formats serve complementary rather than identical purposes. Modular online programmes excel at rapid upskilling in fast-moving fields, whereas traditional degrees cultivate critical inquiry, sustained mentorship, and interdisciplinary debate—qualities that remain difficult to replicate asynchronously.',
        keyVocabularyJson: ['complementary', 'rapid upskilling', 'critical inquiry', 'interdisciplinary', 'asynchronously'],
      },
      {
        part: 3,
        topic: 'Technology & Society',
        prompt: 'What ethical responsibilities do technology companies have when designing tools that capture users’ daily attention?',
        bulletPointsJson: null,
        followUpsJson: [
          'Should governments regulate algorithmic feeds for teenagers?',
          'Can individuals realistically manage digital habits without systemic design changes?',
        ],
        sampleBand7:
          'Companies should be transparent about how algorithms recommend content and provide clear defaults that don’t exploit users’ time, especially younger audiences.',
        sampleBand85:
          'When platforms engineer interfaces specifically to maximize dwell time, design choices carry measurable public-health implications. Ethical stewardship requires moving away from manipulative engagement loops toward humane defaults, transparent algorithmic controls, and independent impact audits.',
        keyVocabularyJson: ['dwell time', 'ethical stewardship', 'humane defaults', 'transparent', 'implications'],
      },
    ]);
  }

  const [{ count: vCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(vocabularyItems);

  if (vCount === 0) {
    await db.insert(vocabularyItems).values([
      {
        word: 'ubiquitous',
        phonetic: '/juːˈbɪk.wɪ.təs/',
        partOfSpeech: 'adjective',
        category: 'Technology',
        bandLevel: 'Band 8.0+',
        meaning: 'Present, appearing, or found everywhere.',
        synonymsJson: ['omnipresent', 'pervasive', 'widespread'],
        antonymsJson: ['rare', 'scarce', 'uncommon'],
        collocationsJson: ['ubiquitous smartphones', 'become ubiquitous', 'ubiquitous presence'],
        exampleSentence: 'Contactless payment terminals have become ubiquitous across major urban centres.',
        fillBlankPrompt: 'Smartphones have become ______ in modern classrooms, reshaping how students take notes.',
        fillBlankAnswer: 'ubiquitous',
      },
      {
        word: 'mitigate',
        phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
        partOfSpeech: 'verb',
        category: 'Environment',
        bandLevel: 'Band 7.5+',
        meaning: 'To make something harmful, unpleasant, or bad less severe or serious.',
        synonymsJson: ['alleviate', 'lessen', 'soften'],
        antonymsJson: ['aggravate', 'intensify', 'exacerbate'],
        collocationsJson: ['mitigate the impact', 'mitigate climate risks', 'mitigate congestion'],
        exampleSentence: 'Expanding urban tree canopies helps mitigate the summer heat-island effect.',
        fillBlankPrompt: 'Expanding green roofs can ______ flooding risks during heavy monsoon rains.',
        fillBlankAnswer: 'mitigate',
      },
      {
        word: 'conducive',
        phonetic: '/kənˈdjuː.sɪv/',
        partOfSpeech: 'adjective',
        category: 'Education',
        bandLevel: 'Band 8.0+',
        meaning: 'Making a certain situation or outcome likely or possible.',
        synonymsJson: ['favorable', 'beneficial', 'supportive'],
        antonymsJson: ['detrimental', 'hindering', 'adverse'],
        collocationsJson: ['conducive to learning', 'conducive environment', 'conducive atmosphere'],
        exampleSentence: 'A quiet, sunlit library is far more conducive to deep concentration than a busy café.',
        fillBlankPrompt: 'Predictable morning routines are highly ______ to sustained academic focus.',
        fillBlankAnswer: 'conducive',
      },
      {
        word: 'disparity',
        phonetic: '/dɪˈspær.ə.ti/',
        partOfSpeech: 'noun',
        category: 'Society',
        bandLevel: 'Band 7.5+',
        meaning: 'A noticeable and often unfair difference between two things.',
        synonymsJson: ['inequality', 'imbalance', 'gap'],
        antonymsJson: ['parity', 'equality', 'uniformity'],
        collocationsJson: ['widening disparity', 'regional disparity', 'income disparity'],
        exampleSentence: 'There remains a stark disparity in high-speed internet access between rural and metropolitan areas.',
        fillBlankPrompt: 'Public investment in transit aims to narrow the economic ______ between outer suburbs and downtown.',
        fillBlankAnswer: 'disparity',
      },
      {
        word: 'articulate',
        phonetic: '/ɑːˈtɪk.jə.lət/',
        partOfSpeech: 'adjective',
        category: 'Academic',
        bandLevel: 'Band 7.5+',
        meaning: 'Able to express thoughts and feelings fluently, clearly, and coherently.',
        synonymsJson: ['eloquent', 'fluent', 'coherent'],
        antonymsJson: ['inarticulate', 'hesitant', 'mumbled'],
        collocationsJson: ['highly articulate', 'articulate argument', 'articulate speaker'],
        exampleSentence: 'She is remarkably articulate when defending complex policy proposals under questioning.',
        fillBlankPrompt: 'Recording practice answers helps candidates become more ______ speakers.',
        fillBlankAnswer: 'articulate',
      },
      {
        word: 'sustainable',
        phonetic: '/səˈsteɪ.nə.bəl/',
        partOfSpeech: 'adjective',
        category: 'Environment',
        bandLevel: 'Band 7.0+',
        meaning: 'Able to be maintained at a steady level without depleting natural resources.',
        synonymsJson: ['viable', 'eco-friendly', 'renewable'],
        antonymsJson: ['unsustainable', 'wasteful', 'depleting'],
        collocationsJson: ['sustainable development', 'sustainable habit', 'long-term sustainable'],
        exampleSentence: 'Cycling infrastructure offers a genuinely sustainable alternative to short car journeys.',
        fillBlankPrompt: 'Switching to reusable packaging is one small step toward ______ consumption.',
        fillBlankAnswer: 'sustainable',
      },
      {
        word: 'double-edged sword',
        phonetic: '/ˌdʌb.əl.edʒd ˈsɔːd/',
        partOfSpeech: 'collocation',
        category: 'Collocations',
        bandLevel: 'Band 7.5+',
        meaning: 'Something that carries both significant advantages and potential drawbacks.',
        synonymsJson: ['mixed blessing', 'two-sided issue'],
        antonymsJson: ['pure benefit', 'unqualified advantage'],
        collocationsJson: ['prove to be a double-edged sword', 'act as a double-edged sword'],
        exampleSentence: 'Remote work can be a double-edged sword: it eliminates commuting, yet blurs boundaries with personal life.',
        fillBlankPrompt: 'Instant messaging is a ______—it speeds up coordination but fragments deep work.',
        fillBlankAnswer: 'double-edged sword',
      },
      {
        word: 'bridge the gap',
        phonetic: '/brɪdʒ ðə ɡæp/',
        partOfSpeech: 'collocation',
        category: 'Collocations',
        bandLevel: 'Band 7.0+',
        meaning: 'To reduce differences or connect two separate groups or stages.',
        synonymsJson: ['narrow the divide', 'reconcile', 'connect'],
        antonymsJson: ['widen the divide', 'polarize'],
        collocationsJson: ['bridge the generational gap', 'bridge the skills gap'],
        exampleSentence: 'Community mentorship programmes help bridge the gap between university theory and workplace practice.',
        fillBlankPrompt: 'Apprenticeships are designed to ______ between classroom theory and industry skills.',
        fillBlankAnswer: 'bridge the gap',
      },
      {
        word: 'phase out',
        phonetic: '/feɪz aʊt/',
        partOfSpeech: 'phrasal verb',
        category: 'Phrasal Verbs',
        bandLevel: 'Band 7.5+',
        meaning: 'To gradually stop using or providing something over a period of time.',
        synonymsJson: ['discontinue', 'withdraw gradually', 'retire'],
        antonymsJson: ['phase in', 'introduce', 'expand'],
        collocationsJson: ['phase out single-use plastics', 'gradually phase out'],
        exampleSentence: 'Several municipalities plan to phase out diesel buses in favour of electric fleets by 2032.',
        fillBlankPrompt: 'Supermarkets are working to ______ single-use plastic bags over the next two years.',
        fillBlankAnswer: 'phase out',
      },
      {
        word: 'stem from',
        phonetic: '/stem frɒm/',
        partOfSpeech: 'phrasal verb',
        category: 'Phrasal Verbs',
        bandLevel: 'Band 7.5+',
        meaning: 'To originate or develop as a direct result of something.',
        synonymsJson: ['arise from', 'derive from', 'result from'],
        antonymsJson: ['lead to', 'cause', 'trigger'],
        collocationsJson: ['stem from a misunderstanding', 'stem from historical factors'],
        exampleSentence: 'Much of the public hesitation around electric cars stems from worries about charging range.',
        fillBlankPrompt: 'Many communication breakdowns ______ assumptions that were never clarified.',
        fillBlankAnswer: 'stem from',
      },
      {
        word: 'foster',
        phonetic: '/ˈfɒs.tər/',
        partOfSpeech: 'verb',
        category: 'Society',
        bandLevel: 'Band 7.5+',
        meaning: 'To encourage the development or growth of ideas, feelings, or relationships.',
        synonymsJson: ['cultivate', 'nurture', 'encourage'],
        antonymsJson: ['suppress', 'stifle', 'discourage'],
        collocationsJson: ['foster innovation', 'foster a sense of belonging', 'foster collaboration'],
        exampleSentence: 'Shared neighbourhood gardens often foster genuine friendships across different age groups.',
        fillBlankPrompt: 'Open-ended seminar discussions help ______ independent critical thinking.',
        fillBlankAnswer: 'foster',
      },
      {
        word: 'pragmatic',
        phonetic: '/præɡˈmæt.ɪk/',
        partOfSpeech: 'adjective',
        category: 'Academic',
        bandLevel: 'Band 8.0+',
        meaning: 'Dealing with things sensibly and realistically in a way based on practical considerations.',
        synonymsJson: ['practical', 'realistic', 'matter-of-fact'],
        antonymsJson: ['idealistic', 'impractical', 'utopian'],
        collocationsJson: ['pragmatic approach', 'pragmatic solution', 'remain pragmatic'],
        exampleSentence: 'Rather than banning smartphones outright, the school took a pragmatic approach by setting clear rules.',
        fillBlankPrompt: 'A ______ compromise allowed both departments to share the laboratory schedule.',
        fillBlankAnswer: 'pragmatic',
      },
    ]);
  }

  const [{ count: gCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(grammarExercises);

  if (gCount === 0) {
    await db.insert(grammarExercises).values([
      {
        topic: 'Tenses',
        exerciseType: 'mcq',
        question: 'Choose the most natural IELTS Part 1 sentence describing an ongoing habit started in the past:',
        optionsJson: [
          'I am living in Lahore since five years.',
          'I have been living in Lahore for five years.',
          'I live in Lahore since five years.',
          'I was lived in Lahore for five years.',
        ],
        correctAnswer: 'I have been living in Lahore for five years.',
        explanation:
          'Use the present perfect continuous ("have been living") with "for + duration" to show an action that began in the past and continues right now.',
        bandTip: 'Examiners notice accurate tense shifts between past habits ("used to") and ongoing duration ("have been + -ing").',
      },
      {
        topic: 'Tenses',
        exerciseType: 'error_correction',
        question: 'Identify the corrected version of: "When I was a student, I use to walk to the campus library every evening."',
        optionsJson: [
          'When I was a student, I used to walk to the campus library every evening.',
          'When I was a student, I am used to walking to the campus library every evening.',
          'When I was a student, I using to walk to the campus library every evening.',
          'When I was a student, I was used to walk to the campus library every evening.',
        ],
        correctAnswer: 'When I was a student, I used to walk to the campus library every evening.',
        explanation:
          'Past repeated habits take "used to + base verb" (never "use to" in affirmative statements, and distinct from "be used to + -ing" which means accustomed to).',
        bandTip: 'Using "used to" vs "would" accurately boosts Grammatical Range in Part 1 & Part 2 narratives.',
      },
      {
        topic: 'Articles',
        exerciseType: 'mcq',
        question: 'Select the sentence with correct article usage for a general Part 3 statement:',
        optionsJson: [
          'The public transport reduces the traffic congestion in big cities.',
          'Public transport reduces traffic congestion in big cities.',
          'A public transport reduces the traffic congestions in big cities.',
          'Public transports reduce traffic congestion in the big cities.',
        ],
        correctAnswer: 'Public transport reduces traffic congestion in big cities.',
        explanation:
          'Uncountable general concepts ("public transport", "traffic congestion") and plural general nouns ("big cities") take zero article.',
        bandTip: 'Dropping unnecessary "the" before abstract or general nouns immediately eliminates one of the most common Band 6 errors.',
      },
      {
        topic: 'Prepositions',
        exerciseType: 'mcq',
        question: 'Complete the sentence accurately: "Public libraries play a vital role ______ promoting lifelong literacy."',
        optionsJson: ['on', 'in', 'for', 'at'],
        correctAnswer: 'in',
        explanation:
          'The fixed collocation is "play a role in + -ing / noun" (not "on" or "at").',
        bandTip: 'Mastering preposition + gerund pairs ("interested in", "responsible for", "capable of") keeps fluency smooth.',
      },
      {
        topic: 'Complex Sentences',
        exerciseType: 'mcq',
        question: 'Which sentence demonstrates a well-formed Band 8 concessive complex structure?',
        optionsJson: [
          'Although urban parks are expensive to maintain, yet they significantly improve mental wellbeing.',
          'Although urban parks are expensive to maintain, they significantly improve mental wellbeing.',
          'Despite urban parks are expensive to maintain, they significantly improve mental wellbeing.',
          'Even though of the maintenance cost, urban parks improve mental wellbeing.',
        ],
        correctAnswer:
          'Although urban parks are expensive to maintain, they significantly improve mental wellbeing.',
        explanation:
          'Never pair "Although" with "but" or "yet" in the main clause; "Despite" must be followed by a noun phrase or gerund, not a full clause.',
        bandTip: 'Clean concessive clauses ("Although...", "Even though...", "Whereas...") are key evidence for Band 7.5+ Grammar.',
      },
      {
        topic: 'Subject-Verb Agreement',
        exerciseType: 'error_correction',
        question: 'Select the grammatically accurate correction for: "The number of remote workers have risen sharply since 2020."',
        optionsJson: [
          'The number of remote workers has risen sharply since 2020.',
          'A number of remote workers has risen sharply since 2020.',
          'The number of remote worker have risen sharply since 2020.',
          'The numbers of remote workers has risen sharply since 2020.',
        ],
        correctAnswer: 'The number of remote workers has risen sharply since 2020.',
        explanation:
          '"The number of + plural noun" takes a singular verb ("has risen"), whereas "A number of + plural noun" means "several" and takes a plural verb.',
        bandTip: 'Subject-verb agreement errors on long noun phrases frequently cap grammar scores at Band 6.5.',
      },
      {
        topic: 'Sentence Structure',
        exerciseType: 'mcq',
        question: 'Which option uses a non-defining relative clause correctly for Part 2 elaboration?',
        optionsJson: [
          'My hometown is near the mountains, which makes winter mornings especially scenic.',
          'My hometown is near the mountains, that makes winter mornings especially scenic.',
          'My hometown is near the mountains, what makes winter mornings especially scenic.',
          'My hometown is near the mountains, where makes winter mornings especially scenic.',
        ],
        correctAnswer:
          'My hometown is near the mountains, which makes winter mornings especially scenic.',
        explanation:
          'Sentential relative clauses referring back to the whole preceding idea always use ", which + singular verb" (never "that" or "what").',
        bandTip: 'Commenting on your own clause with ", which means..." or ", which makes..." effortlessly adds complex sentence variety.',
      },
      {
        topic: 'Conditionals',
        exerciseType: 'mcq',
        question: 'Choose the accurate second conditional for a hypothetical Part 3 question:',
        optionsJson: [
          'If cities would invest more in bike lanes, fewer residents will drive short distances.',
          'If cities invested more in bike lanes, fewer residents would drive short distances.',
          'If cities invest more in bike lanes, fewer residents would drive short distances.',
          'If cities had invested more in bike lanes, fewer residents would drive yesterday.',
        ],
        correctAnswer:
          'If cities invested more in bike lanes, fewer residents would drive short distances.',
        explanation:
          'The second conditional (hypothetical present/future) pairs "If + past simple" with "would/could + base verb" (never "would" inside the if-clause).',
        bandTip: 'Part 3 questions often ask "What would happen if..." — match with clean second conditionals.',
      },
    ]);
  }
}
