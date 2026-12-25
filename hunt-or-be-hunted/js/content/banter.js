// Conversations between people who do not know a moose is listening.
// who: [hunter id, persona id (see PERSONAS in hunters.js) or null for anyone, ...] in speaking order; lines: [speaker index, text], under 50 characters each.
// Played line by line when two people stand near each other and nobody is alarmed.
export const BANTER = [
  // --- anybody ---
  { who: [null, null], lines: [[0, 'Is it true they can smell fear?'], [1, 'I think that is dogs.'], [0, 'What do they smell, then?'], [1, 'You, mostly.']] },
  { who: [null, null], lines: [[0, 'What do we do if one charges?'], [1, 'Lie down and play dead.'], [0, 'That is bears.'], [1, 'Then I do not know, Phil.']] },
  { who: [null, null], lines: [[0, 'What is the plural of moose?'], [1, 'A problem.']] },
  { who: [null, null], lines: [[0, 'Where are we on the map?'], [1, 'That is a placemat.'], [0, 'It has a lake on it.'], [1, 'That is gravy.']] },
  { who: [null, null], lines: [[0, 'I heard he threw a man onto a barn.'], [1, 'There is no barn around here.'], [0, 'Not any more.']] },
  { who: [null, null], lines: [[0, 'They say he weighs half a ton.'], [1, 'Who weighed him?'], [0, 'Dennis. Briefly.']] },
  { who: [null, null], lines: [[0, 'What is the plan?'], [1, 'You make a noise. I shoot.'], [0, 'What kind of noise?'], [1, 'You will think of something.']] },
  { who: [null, null], lines: [[0, 'Do you think it hurts?'], [1, 'The moose?'], [0, 'No. Dennis.']] },
  { who: [null, null], lines: [[0, 'Did you lock the truck?'], [1, 'Against a moose?'], [0, 'He was in Barry\'s truck for an hour.'], [1, 'Doing what?'], [0, 'Radio, mostly.']] },
  { who: [null, null], lines: [[0, 'My wife thinks this is a spa weekend.'], [1, 'Mine booked it as a spa weekend.']] },
  { who: [null, null], lines: [[0, 'If I go up, tell my wife I love her.'], [1, 'And if you come down?'], [0, 'Tell her I am working late.']] },
  { who: [null, null], lines: [[0, 'Always hunt in pairs, they said.'], [1, 'Why pairs?'], [0, 'So one of us can describe it.']] },
  { who: [null, null], lines: [[0, 'I have a good feeling about today.'], [1, 'You said that last time.'], [0, 'And I landed on moss.']] },
  { who: [null, null], lines: [[0, 'Did you hear that?'], [1, 'That was your stomach.'], [0, 'It came from over there.'], [1, 'You have a very big stomach.']] },
  { who: [null, null], lines: [[0, 'What can you see through those?'], [1, 'Brown.'], [0, 'What kind of brown?'], [1, 'All of it.']] },
  { who: [null, null], lines: [[0, 'He cannot get both of us.'], [1, 'The Hendersons said that.'], [0, 'What happened to the Hendersons?'], [1, 'They do jigsaws now.']] },
  { who: [null, null], lines: [[0, 'They say you should never run.'], [1, 'What should you do?'], [0, 'They do not say.']] },
  { who: [null, null], lines: [[0, 'What do you do, normally?'], [1, 'Life insurance.'], [0, 'Any good?'], [1, 'Ask me tonight.']] },
  { who: [null, null], lines: [[0, 'I cannot feel my toes.'], [1, 'That is a good sign.'], [0, 'Is it?'], [1, 'It means you remember having them.']] },
  { who: [null, null], lines: [[0, 'Why are you wearing two vests?'], [1, 'In case he gets through one.']] },
  { who: [null, null], lines: [[0, 'Which way is the wind?'], [1, 'Away from the chili.'], [0, 'Then it is my fault. Sorry.']] },
  { who: [null, null], lines: [[0, 'Stay close to me.'], [1, 'Is that safer?'], [0, 'For me, yes.']] },
  { who: [null, null], lines: [[0, 'I brought rope.'], [1, 'What for?'], [0, 'I thought you would know.']] },
  { who: [null, null], lines: [[0, 'There are more of us than him.'], [1, 'There were more of us this morning.']] },
  // --- Gary ---
  { who: ['gary', null], lines: [[1, 'How is the arm?'], [0, 'Which one?']] },
  { who: ['gary', null], lines: [[0, 'What did you pay for your permit?'], [1, 'Sixty.'], [0, 'SIXTY?'], [1, 'There is a website, Gary.']] },
  { who: ['gary', null], lines: [[1, 'What did Linda say about today?'], [0, 'She said "mm".'], [1, 'That is bad.'], [0, 'There were two of them.']] },
  { who: ['gary', null], lines: [[1, 'Is it the same moose as last time?'], [0, 'We did not exchange names.']] },
  { who: ['gary', null], lines: [[1, 'Does it get easier, Gary?'], [0, 'The middle part does.']] },
  { who: ['gary', 'dale'], lines: [[1, 'Dale could carry you, Gary.'], [0, 'Where to?'], [1, 'The car. Save him the trouble.']] },
  { who: ['gary', 'terry'], lines: [[1, 'How did you get here, Gary?'], [0, 'This year? By road.']] },
  { who: ['gary', 'chad'], lines: [[1, 'Wait. Are you THE Gary?'], [0, 'There is a "the"?'], [1, 'You have four million views.'], [0, 'Has Linda seen it?'], [1, 'Linda is the top comment.']] },
  { who: ['gary', 'tracker'], lines: [[1, 'These prints are yours, Gary.'], [0, 'Where do they go?'], [1, 'They just stop.']] },
  { who: ['gary', 'deb'], lines: [[0, 'Any tips, Deb?'], [1, 'One.'], [0, 'What is it?'], [1, 'Go home, Gary.']] },
  { who: ['gary', 'camper'], lines: [[1, 'Is it safe around here?'], [0, 'Oh, completely.'], [1, 'What happened to your neck?'], [0, 'Here, mostly.']] },
  { who: ['gary', 'adjuster'], lines: [[1, 'It says here you "fell upwards".'], [0, 'At first, yes.']] },
  // --- the regulars ---
  { who: ['terry', null], lines: [[1, 'How long have you been up there?'], [0, 'What day is it?'], [1, 'Saturday.'], [0, 'Then no time at all.']] },
  { who: ['dale', null], lines: [[1, 'Dale. You are on my foot.'], [0, 'Dale thought that was a root.'], [1, 'It is fine. I have another one.']] },
  { who: ['dale', null], lines: [[1, 'Could you take him? The moose?'], [0, 'Dale could take him.'], [1, 'Could he take you?'], [0, 'Dale has thought about that.']] },
  { who: ['dale', 'deb'], lines: [[0, 'Dale thinks you are the best, Deb.'], [1, 'Dale is standing on my hat.']] },
  { who: ['tracker', null], lines: [[0, 'He passed here an hour ago.'], [1, 'How can you tell?'], [0, 'I waved.']] },
  { who: ['tracker', null], lines: [[0, 'A male. Nine years old. Tired.'], [1, 'That is my footprint, Rick.'], [0, 'Get some sleep, son.']] },
  { who: ['chad', null], lines: [[1, 'Are you filming me?'], [0, 'I am filming near you.'], [1, 'Do I get paid?'], [0, 'In exposure.'], [1, 'I had that last winter. I lost a toe.']] },
  { who: ['chad', 'camper'], lines: [[1, 'Are you somebody?'], [0, 'Two million people think so.'], [1, 'I will ask my daughter.']] },
  { who: ['deb', null], lines: [[1, 'What do you do for fun, Deb?'], [0, 'This.'], [1, 'And to relax?'], [0, 'This, lying down.']] },
  { who: ['caller', null], lines: [[1, 'Do the moose thing, Walt.'], [0, 'Muuuuuh.'], [1, 'Do a different one.'], [0, 'That IS a different one.']] },
  { who: ['caller', null], lines: [[1, 'You have something on your face.'], [0, 'That is camouflage.'], [1, 'It is yogurt, Walt.']] },
  { who: ['kyles', null], lines: [[1, 'Nobody move. There is a moose.'], [0, 'It is us. The Kyles.'], [1, 'It TALKS.']] },
  { who: ['poacher', null], lines: [[1, 'Is that legal?'], [0, 'Which part?']] },
  { who: ['ranger', 'poacher'], lines: [[0, 'Do you have a permit for that, Pete?'], [1, 'For an umbrella?'], [0, 'That is a rifle, Pete.'], [1, 'It has not rained yet.']] },
  { who: ['ranger', null], lines: [[0, 'Can you describe the moose?'], [1, 'Big.'], [0, 'Anything else?'], [1, 'Then very big. Then small.']] },
  // --- the campground ---
  { who: ['camper', 'ranger'], lines: [[0, 'Are we allowed to pet him?'], [1, 'You are. Once.']] },
  { who: ['camper', 'camper'], lines: [[0, 'It is so quiet out here.'], [1, 'I know. I brought a speaker.']] },
  { who: ['camper', 'camper'], lines: [[0, 'You said you had the tent.'], [1, 'I said I had the tent poles.'], [0, 'What are we sleeping in, then?'], [1, 'Around the poles.']] },
  { who: ['camper', 'camper'], lines: [[0, 'What was that noise?'], [1, 'Nature.'], [0, 'Can you ask it to stop?']] },
  { who: ['camper', 'camper'], lines: [[0, 'The sign says do not feed the moose.'], [1, 'I did not feed him. He helped himself.'], [0, 'To what?'], [1, 'The table.']] },
  { who: ['camper', 'camper'], lines: [[0, 'Which one is the big dipper?'], [1, 'That is a drone.'], [0, 'And that one?'], [1, 'That is Craig.']] },
  // --- people who came together ---
  { who: ['dad', 'son'], lines: [[0, 'Listen to that, son. Nothing.'], [1, 'I was listening to something, Dad.']] },
  { who: ['dad', 'son'], lines: [[0, 'My father brought me here once.'], [1, 'What did he do?'], [0, 'He shouted. Then we left.']] },
  { who: ['groom', 'bestman'], lines: [[0, 'You have the rings, right?'], [1, 'The rings are safe.'], [0, 'Safe where?'], [1, 'Wet.']] },
  { who: ['husband', 'denise'], lines: [[1, 'It is twenty past. We should be relaxed.'], [0, 'I am relaxed.'], [1, 'You are behind.']] },
];

/** One-liners into a radio or phone. */
export const RADIO = [
  'I have visual on... a bush. It is a bush.', 'Tell her I am working late.', 'No, a MOOSE. M, O... yes.', 'How do you spell "trampled"?', 'We have lost Dennis. He is fine. He is up.', 'What does it mean when the ears go back?', 'Copy that. What is a flank?', 'Negative. Negative. It is looking at me.',
  'It is not a big moose. It is a close moose.', 'I said "cover me", not "cover your eyes".', 'Nothing yet. A log. The log just moved.', 'Quick question. Which mushrooms?', 'Does the insurance cover "again"?', 'I will be home by six. In some form.', 'Can you look up if they climb? Quickly.', 'If this cuts out, it was a moose.',
  'Hold on. Something is eating the antenna.', 'Twelve o\'clock. My twelve. What is yours?', 'Do not send Craig. We already sent Craig.', 'We are down to one sandwich. Over.', 'He went left. No, the moose. I went up.', 'Yes, I am being careful. I am in a tree.', 'Is there a number for the moose? To complain?', 'Honey, how much was the truck, roughly?',
  'He is in the trees. Which trees? The TREES.', 'I found the campsite. It is in three places.', 'Can you hear me now? Good. So can he.', 'Tell the office I am looking into a merger.', 'No, it is going well. Nobody has seen us.',
];

/** Said after landing, while getting up or limping away. */
export const AFTERMATH = [
  'I would like to go home now.', 'I have seen the top of the trees.', 'Nobody tell my family.', 'Is my hat okay?', 'That is a zero-star forest.', 'I passed a bird. We nodded.', 'I am going to lie here and be moss.', 'He did not even seem angry.', 'I was thinking about lunch the whole way.', 'I left a shoe up there.',
  'How long was I gone?', 'I have changed my mind about vegetables.', 'I saw my whole life. It was mostly parking.', 'Who do I speak to about him?', 'Does anybody have a smaller animal?', 'I landed on my sandwich. It helped.', 'I am never doing nature again.', 'What did I ever do to... oh. Right.', 'Still a better flight than last Christmas.', 'Can a moose be sued? Asking quickly.',
  'Somebody hold the forest still.', 'Tell my boss I will be late. Tell him May.', 'Nothing broken. Except the mood.', 'I was taller this morning.', 'I want to go back to the gift shop.', 'My phone says I climbed four floors.', 'He looked back. He checked I was all right.', 'I think I left my knees over there.', 'Do not help me up. I like it down here.', 'I am switching to fish.',
  'So THAT is what the helmet was for.', 'I would do that again. No, I would not.',
];

/** Gary phones home once per visit, when he thinks he is alone. One story, told in order. The first message is for a Gary who has not flown yet. */
export const VOICEMAIL = [
  ['Hi, Linda. It is Gary. Your husband.', 'I am in the forest. It is going very well.', 'I have not seen anything. That is good, I think.', 'I love you. Is there more mustard? I love you.'],
  ['Linda, it is me. I am not at the dentist.', 'It was not a fall. It was more of a throw.', 'I told the doctor it was a ladder.', 'It was not a ladder, Linda.'],
  ['Hi. It is Gary. One arm is fine.', 'I got your message. Yes. I know. Golf.', 'You went WITHOUT me?', 'What does he mean, "a natural"?'],
  ['Linda! Congratulations on the trophy.', 'No, I cannot look at it. I cannot turn my head.', 'I am just out getting some air.', 'Quite a lot of air, usually.'],
  ['Hi, love. The crutch is going well.', 'He looked at me today. He remembered.', 'No. Not the doctor, Linda. The moose.', 'It is nice to be remembered.'],
  ['Linda, how is the tournament?', 'I am mostly plaster now. It is quite warm.', 'I brought him an apple. Do not laugh.', 'He ate the permit.'],
  ['Linda says hello. No, not to me. To you.', 'She made you a sandwich.', 'I told her you do not eat ham.', 'She said you two would work it out.'],
  ['Hi, love. The clinic has named a chair after me.', 'There is a little plaque. It has my height on it.', 'No, Linda.', 'Not that height.'],
  ['Linda, the insurance man called. He was crying.', 'He wants to know what the moose wants.', 'I said I would find out.', 'It is leaves, Linda. It was always leaves.'],
  ['Linda, I met a man on the way down.', 'He was on the way up.', 'We only had a second, but he seemed nice.', 'His name is Dennis. He is coming for dinner.'],
  ['Linda, I have been thinking about my life.', 'You get about four seconds up there.', 'It turns out that is plenty.', 'Shall we paint the kitchen yellow?'],
  ['Linda! I saw you on television!', 'I was passing a house at the time. Quite high.', 'They have one of those windows in the roof.', 'You looked wonderful.'],
  ['Do not hold dinner. I have a good feeling.', 'No. Not about getting him.', 'About the landing.', 'I have found a really soft spot, Linda.'],
  ['A boy asked what I will do when I get him.', 'I said, get who?', 'He said, the moose. I had to sit down.', 'Get him, Linda. What would I do all day?'],
  ['There is no signal out here, Linda.', 'There never has been.', 'I just like to say it out loud.', 'He listens, you know. He is behind that tree.'],
];
/** When he runs out of news he starts again from here. */
export const REDIAL = 7;
/** Messages break off. The next one goes on from the same sentence, after one of these. {what} is where he ended up. */
export const CUT_OFF = {
  thrown: ['Sorry, Linda. We were cut off. By a {what}.', 'Linda, me again. Something came up. It was me.', 'Sorry, love. I had to go. Quite far, actually.', 'Me again. That noise at the end was a {what}.'],
  seen: ['It was not you, Linda. It was the moose.', 'Sorry, Linda. He was standing right there.', 'Me again. I had to whisper. He was listening.'],
  late: ['Linda, me again. I know. We had breakfast.', 'Where was I? I know. I told you at dinner.'],
};
