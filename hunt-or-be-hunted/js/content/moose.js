// What moose would say, shown as subtitles. Cows sound like somebody who has seen a lot of bulls; calves have questions; rivals have opinions about grass.
// Under 50 characters, so they can be read while being charged at.

/** Any cow. Her own type (COW_TYPES) has lines for the same moments. */
export const COW = {
  shy: ['Do I know you?', 'I am eating.', 'Are you lost, or is this it?', 'That is close enough. No, back a bit.', 'Is this about the mud?', 'Oh. A bull. Great.', 'You can stand there. Not there. There.', 'Can I help you with something?'],
  snub: ['You smell like soap.', 'Is that what you are wearing?', 'My mother warned me about bulls with six points.', 'I have standards. They are not high. And yet.', 'Have you considered mud?', 'Come back when I can smell you.', 'You look very clean. Are you ill?', 'I have met nicer stumps.'],
  spooked: ['Absolutely not.', 'No. Nope. No.', 'I knew it. I KNEW it.', 'And I had only just sat down.', 'This is why we do not come here.', 'I am going to go and be a different cow.', 'Loud noises are a no from me.', 'And that is my cue.'],
  hello: ['Fine. You have twelve seconds.', 'All right. What can you do?', 'Go on. Do the legs.', 'Show me something I have not seen in a bog.', 'Well. You are tall.', 'I suppose there is nobody else.', 'You may dance. I may watch.', 'Try not to hit the tree.'],
  hit: ['Oh. Okay.', 'He has rhythm.', 'Go on.', 'I did not hate that.', 'Huh. Do that one again.', 'That was nearly elegant.', 'Where did you learn that?', 'Careful. I might blink.'],
  miss: ['That was my hoof.', 'Are you counting out loud?', 'Other left.', 'Was that a step, or a fall?', 'I had eight toes this morning.', 'The beat was over here.', 'Breathe.', 'We can pretend that did not happen.'],
  win: ['I have made worse decisions.', 'Fine. But I choose the bog.', 'You will do. Do not tell the others.', 'All right. Where do you keep the willow?', 'Somebody has to look after you.', 'I said yes. Stop doing the legs.', 'You are an idiot. I am coming with you.', 'Let us never speak of the third step.'],
  lose: ['I just remembered a bog I need to be in.', 'This was nice. No, it was not.', 'I have a headache. It is you.', 'Good luck with the legs.', 'I think we should see other moose. I have started.', 'Let us just say it was the mud.', 'I am going to stand somewhere else now.', 'You will make some stump very happy.'],
  family: ['Did you eat?', 'Your son is stuck in a bush.', 'There is a man in that tree. Was that you?', 'You have a chair on your head.', 'We talked about the campground.', 'That hat is still warm, dear.', 'Shot again? Let me see. No, turn round.', 'It is your turn with the calf.', 'You said you would be home by dusk.', 'Do not bring that indoors. We have no indoors.', 'I can hear you thinking. Stop it.', 'Did you win? You do not look like you won.'],
};

/** Who she is. wants shifts how strongly she likes a bull to smell (see ai/moose/cow.js). lines replace or join COW for the same moment. */
export const COW_TYPES = [
  { id: 'critic', wants: 6, about: 'Has seen better. Will tell you where.', lines: { shy: ['Is this the whole act?', 'I was told there would be antlers.'], snub: ['I have seen this before. It was better.', 'The entrance needs work. Go out and come back in.'], hello: ['You have one dance. I already have notes.'], hit: ['Adequate.', 'Oh. That was almost deliberate.'], miss: ['Predictable.', 'I winced.'], win: ['Two and a half hooves out of four. I will stay.'], lose: ['I am leaving at the interval.'], family: ['You launched that one a little late, I thought.', 'Nice distance. A bit showy.', 'Yesterday was better.'] } },
  { id: 'shy', wants: -4, about: 'Hopes you did not see her. You did not.', lines: { shy: ['Please look at something else.', 'I am not here. I am a shrub.'], snub: ['You are very loud. You have not spoken, but still.'], hello: ['Okay. Is anybody watching? Okay.'], hit: ['Oh. That was nice. Sorry.', 'I did one! Sorry. You did one.'], miss: ['My fault. It was not. But it was.'], win: ['I would like to stay, if it is no bother.'], lose: ['I have to go and be somewhere smaller.'], family: ['I liked it when you were quiet. That was Tuesday.', 'Is that a hunter, or a post? I waved at it.'] } },
  { id: 'romantic', wants: 0, about: 'Has already named the calves.', lines: { shy: ['I dreamed of somebody tall. You will do.', 'Did you feel that? Destiny. Or a root.'], snub: ['In my dream you smelled much worse.'], hello: ['Dance like nobody is reloading.'], hit: ['I felt that in all four stomachs.', 'Our song. It is mostly breathing.'], miss: ['Even your mistakes have rhythm. Not good rhythm.'], win: ['We will grow old together. You have started.'], lose: ['It was beautiful. It was also very bad.'], family: ['Say something nice. No, with words.', 'Look at the moon. That is a flashlight. RUN.'] } },
  { id: 'practical', wants: 2, about: 'Has a bog at four.', lines: { shy: ['I have a bog at four. What is it?', 'Is this going to take long?'], snub: ['No mud, no meeting. It is a simple system.'], hello: ['Right. From the left, please.'], hit: ['Good. Next.', 'We are on schedule.'], miss: ['We can skip that part.'], win: ['You will do. Here is how the meadow works.'], lose: ['We will let you know.'], family: ['There is a twig in your ear. Since March.', 'The calf needs willow. You need a list.'] } },
  { id: 'veteran', wants: 4, about: 'You are not her first bull. You are not her fourth.', lines: { shy: ['Oh, good. Another one.', 'Let me guess. You have a lake.'], snub: ['My last bull smelled worse. I miss that.'], hello: ['Go on, then. The last one fell over.'], hit: ['The last one could not do that.', 'Hm. You have had lessons.'], miss: ['There it is. They all do that one.'], win: ['I said never again. I say that about mud, too.'], lose: ['You remind me of all of them.'], family: ['My last bull knew where the berries were.', 'You snore. The ducks have complained.'] } },
  { id: 'hungry', wants: -2, about: 'Is listening. Is also eating.', lines: { shy: ['That willow is taken.', 'Mmf. What?'], snub: ['You are standing on lunch.'], hello: ['Dance over there. I can see it from the food.'], hit: ['Mm. That was either you or the fireweed.'], miss: ['I nearly dropped my leaf.'], win: ['You are nearly as nice as a shrub.'], lose: ['It is not you. It is lunch.'], family: ['Are you going to finish that tree?', 'I saved you a stick.'] } },
  { id: 'gossip', wants: 1, about: 'Knows about the truck.', lines: { shy: ['Oh, it is YOU. We were just talking about you.', 'Was it you who walked into that truck?'], snub: ['They all say you smell of soap. I defended you.'], hello: ['Quickly. Before Brenda sees.'], hit: ['Oh, I am telling everyone about that.'], miss: ['I am telling everyone about that as well.'], win: ['Do not tell anybody. I already have.'], lose: ['Kevin said you would do that.'], family: ['Lars is seeing somebody. It is a puddle.', 'You did not hear this from me. Doug ate a chair.', 'Everyone knows about the porta-potty.'] } },
  { id: 'thinker', wants: 0, about: 'Was looking at a stone. It was going well.', lines: { shy: ['Which of us is approaching, really?', 'I was looking at a stone. It was going well.'], snub: ['You smell of nothing. What are you hiding?'], hello: ['We will dance. Afterwards we will be the same.'], hit: ['For a moment I forgot about winter.'], miss: ['We all step on somebody.'], win: ['I had six reasons to say no. I lost the list.'], lose: ['I will think of you. Briefly. From far away.'], family: ['If he lands and nobody sees it, did he fly?', 'The calf asked "why". I had nothing.'] } },
  { id: 'dancer', wants: 3, about: 'Regional champion. Three years running.', lines: { shy: ['Regionals. Three years running. You?', 'I stretch before I eat.'], snub: ['I do not dance with anybody this clean.'], hello: ['From the top. And smile.'], hit: ['Point the hoof. Better.', 'And five, six.'], miss: ['Again. No. Stop. Again.'], win: ['We have work to do. We start at dawn.'], lose: ['My last partner was a stump. He had timing.'], family: ['You charge on the off beat.', 'Shoulders. SHOULDERS.'] } },
  { id: 'wary', wants: 0, about: 'Has met the Kyles.', lines: { shy: ['Are you two men in a suit?', 'Say something only a moose would know.'], snub: ['That is what two men would smell like.'], hello: ['Turn around. Slowly. No zipper. All right.'], hit: ['Men cannot do that. All right.'], miss: ['That is how a Kyle would do it.'], win: ['I checked for a zipper twice. I am staying.'], lose: ['I can hear somebody breathing in there.'], family: ['That bush has boots on.', 'I counted your legs again. Still four.'] } },
];
const TYPE_OF = {
  critic: ['Moossandra', 'Marguerite', 'Moosadora'], shy: ['Fern', 'Willow', 'Lily Pad'], romantic: ['Moosephine', 'Juniper', 'Moosa Lisa'], practical: ['Brenda', 'Patricia', 'Agnes'], veteran: ['Gladys', 'Olga', 'Bogdana'],
  hungry: ['Birchwood', 'Tamarack', 'Clover'], gossip: ['Moosha', 'Mooselle', 'Beverly'], thinker: ['Moonmoose', 'Hazel'], dancer: ['Antlerina', 'Moosanna'], wary: ['Winifred', 'Edith'],
};
const byId = Object.fromEntries(COW_TYPES.map((t) => [t.id, t])), byName = {}; for (const id in TYPE_OF) for (const n of TYPE_OF[id]) byName[n] = byId[id];
/** The personality behind a cow's name. Always returns one. */
export const cowType = (name) => byName[name] || COW_TYPES[String(name || '').length % COW_TYPES.length];
/** What this cow says at a moment: her own lines first, padded with everybody's. cowLines('Brenda', 'snub') */
export const cowLines = (name, key) => { const own = cowType(name).lines[key] || [], all = COW[key] || []; return own.concat(own, all); };

/** Calves. They follow you, and they have questions. */
export const CALF = [
  'Why?', 'Are we there yet?', 'I licked a frog.', 'Dad. Dad. Dad. Dad.', 'My knees are doing the thing again.', 'I can do a charge too.', 'What is a permit?', 'Where do the hunters go?', 'Do they bounce?', 'What is Gary for?',
  'When do I get a hat?', 'I am hungry. I ate. I am hungry.', 'Why do they wear orange if they are hiding?', 'That man said a word.', 'Can I see your scar again?', 'I am tall. Look. I am on a rock.', 'I have a rock. His name is Rock.', 'Why is that moose flat?', 'How many legs is normal?', 'Can we keep the goose?',
  'I counted to four. That is all of them.', 'Dad, your hat is a chair.', 'Is it rude to kick a wolf?', 'What does he mean, "send help"?', 'I do not need a nap. YOU need a nap.', 'Can I throw the little one?', 'I said sorry to the tree.', 'Is tomorrow also a forest?', 'Do fish know about us?', 'Why do you smell like that on purpose?',
  'I am being very brave. Stand closer.', 'Mom says ask you. You say ask Mom.', 'Were you ever small? How small?', 'I fell in a pond. I liked it.', 'Who put the antlers on you?',
];

/** Any rival, by moment. What each resident bull says on top of this is in RIVAL_LINES. */
export const RIVAL = {
  notice: ['This meadow is taken.', 'Can I help you?', 'That is my grass you are looking at.', 'You are in my light.', 'Oh good. Exercise.', 'Nice antlers. Are they finished?', 'There is a perfectly good swamp over there.', 'I was here first. I am always here first.'],
  charge: ['Move.', 'Mind the tree.', 'Coming through.', 'I do not have brakes.', 'You will want to lie down after this.', 'Excuse me.', 'This is my good shoulder.', 'Hold still. This works better if you hold still.'],
  stagger: ['Lucky.', 'I was looking at a bird.', 'That was a free one.', 'I felt that. I did not like it.', 'Who taught you that? A truck?', 'Ow. I mean, ha.', 'My ear is ringing. Is it yours?', 'Do that again and I will be cross.'],
  lock: ['Hnnngh.', 'Did you have willow for lunch?', 'You have something in your teeth.', 'I can do this all day. I cannot.', 'Is this your neck, or mine?', 'Stop breathing on me.', 'So. Do you come here often?', 'Push. No, the other way. PUSH.'],
  lose: ['I was leaving anyway.', 'Keep it. It floods.', 'I let you. Tell everyone I let you.', 'I have another meadow. You would not know it.', 'The grass was going off anyway.', 'Best of three? No? No.', 'You hit like a tree. That is a compliment.', 'I am not limping. This is how I walk.'],
  win: ['Run along, calf.', 'And stay off the grass.', 'Same time tomorrow?', 'You did well. For a deer.', 'Tell your friends. Both of them.', 'That was almost exercise.', 'I was not awake for most of that.', 'Go and lie down somewhere cheaper.'],
};
/** The residents, by territory number. Each RIVALS entry in names.js carries its own as `lines`. */
export const RIVAL_LINES = {
  1: { // Kevin
    notice: ['This is MY meadow. I have had it since Tuesday.', 'Can you not? I am busy being alone.', 'Do not tell my mom I am here.', 'I am nearly two.'],
    charge: ['AAAAA. I mean, grrr.', 'Watch the antlers. They are new.', 'I saw my dad do this once.'], stagger: ['That is not fair. You are OLD.', 'Time out. TIME OUT.', 'My antler. My ANTLER.'],
    lock: ['What do we do now? Nobody told me this bit.', 'Are you holding back? Please say yes.', 'I can smell what you had for lunch.'], win: ['I won? I WON? Somebody saw that, right?', 'I would like to do that again, but never.'], lose: ['Whatever. I did not even want a meadow.', 'I am telling everyone it was a tie.', 'Mom!'] },
  2: { // Lars
    notice: ['You are standing in my reflection.', 'Look all you like. Everybody does.', 'Oh dear. Is that your actual coat?'], charge: ['Observe the neck.', 'I usually do this in slow motion.', 'Not near the puddle.'], stagger: ['My good side. Both of them.', 'Is it swelling? Be honest.', 'Do you know how long this took?'],
    lock: ['You are creasing me.', 'Do you moisturize? You should moisturize.', 'Mind the beard.'], win: ['I would shake your hoof, but look at it.', 'Somebody should paint this.'], lose: ['I shall be beautiful somewhere else.', 'Tell the puddle goodbye.'] },
  3: { // The Widower. He is not a talker
    notice: ['...', 'I wondered when.'], charge: ['...'], stagger: ['Good.'], lock: ['...', 'She liked this meadow.'], win: ['Go home. Somebody is waiting.'], lose: ['Thank you.', 'Look after the moss.'] },
  4: { // Old Ironrack
    notice: ['I have outlived better ideas than you.', 'I was old when that mountain was a hill.', 'Is it autumn already?'], charge: ['Stand still. It is quicker.', 'I taught the avalanche that.'], stagger: ['Hm. That one I felt.', 'Your grandfather hit harder. But less.'],
    lock: ['Take your time. I have a century.', 'I have leaned on cliffs that gave up sooner.'], win: ['Back down the hill. Mind the loose stones.', 'Come back when there is more of you.'], lose: ['The view was getting old. So was I.', 'It is cold up here. You will see.', 'Be good to my rock.'] },
  5: { // Crispy
    notice: ['It started right about where you are standing.', 'Do you have a light?', 'I liked it better when it was brighter.'], charge: ['Feel that draft? That is me.', 'Stop, drop, and so on.'], stagger: ['Fine. I grow back.', 'Most of me is numb. Go on.'],
    lock: ['You are warm. I like warm.', 'Is something burning? Good.'], win: ['You are done. Well done.', 'Mind the ash. That was my cousin\'s bush.'], lose: ['It all grows back. That is the problem.', 'Keep it. Mind the lightning.'] },
  6: { // Swamp Donkey Steve
    notice: ['This is a private bog.', 'Come in. Wipe nothing.', 'You are standing on my cousin.'], charge: ['*wet noises*', 'Incoming. Slowly.', 'Something fell off. Keep going.'], stagger: ['Some of that was frog.', 'That bit was loose anyway.'],
    lock: ['Do not let go. We are sinking.', 'That is not my leg. Is it yours?', 'You will need a bath. I will not.'], win: ['Now you smell like me. That is for life.', 'The bog has spoken. It said "glop".'], lose: ['The bog chooses. The bog is an idiot.', 'I will be underneath if you need me.'] },
  7: { // Doug
    notice: ['You gonna finish that?', 'Do you have any bread on you?', 'I came for the breakfast. I stayed.'], charge: ['Hang on. Chewing.', 'I am coming over. Give me a minute.'], stagger: ['My bun.', 'Oof. There goes lunch.'],
    lock: ['You smell like leaves. Who hurt you?', 'I will just sit, if it is all the same.'], win: ['No hard feelings. I am soft all the way through.', 'Want a bun?'], lose: ['Can I keep the garbage? Just the garbage.', 'Fair enough. What time is lunch?'] },
};

const MOMENT = new Map([...Object.entries(COW), ...Object.entries(RIVAL)].map(([key, list]) => [list, key]));
/** For the code that makes them talk: hand in a COW or RIVAL pool and get what this particular cow or bull would say. Other lists pass through. */
export function inOwnWords(def, lines) {
  const key = MOMENT.get(lines); if (!key) return lines; if (COW[key] === lines) return cowLines(def.name, key);
  const own = def.lines?.[key]; return own ? own.concat(own, lines) : lines;
}
