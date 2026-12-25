// The telephone. You take pictures of yourself with it. The followers of whoever dropped it have noticed nothing, except that the pictures got better.
// {n} = first name of the previous owner. A comment may start with "handle: ". Nobody ever mentions that this is a moose. They only notice OTHER moose.

/** The album. q = how much people like it (0..2). hint = how to get it, shown while it is missing. */
export const SHOTS = {
  face: { name: 'Just the face', hint: 'Take a picture of yourself', q: 0.3, say: ['{n} you look tired', 'new filter?', 'who does your hair', 'the jawline is BACK', '{n} did you do something different', 'zoom out please', 'is this the skincare one'] },
  oblivious: { name: 'Behind you', hint: 'Somebody in the picture who has not noticed you', q: 1.1, say: ['who is that behind you', 'DOES HE KNOW', 'nobody tell him', 'sir. sir turn around', 'he is just having his lunch', 'i have been shouting at my phone for an hour'] },
  aimed: { name: 'Held at gunpoint', hint: 'Somebody aiming at you while you smile', q: 1.5, say: ['is that man ok', '{n} there is a man', '{n} THERE IS A MAN', 'great light, bad neighbourhood', 'the guy at the back does not like this one', 'he is pointing at something'] },
  air: { name: 'Photobomb', hint: 'Somebody in the air', q: 2, say: ['what is that in the sky', 'is that my dentist', 'how did you get the timing', 'the man at the top has lovely boots', 'is he ok. is he still going', 'he looks so free'] },
  down: { name: 'Nap time', hint: 'Somebody lying down. Your doing', q: 0.8, say: ['is he asleep', 'let him rest', 'he looks comfortable', 'mud is so good for the skin', 'one of you is having a better day'] },
  stuck: { name: 'Tree topper', hint: 'Somebody up a tree who did not climb it', q: 1.4, say: ['there is a man in that tree', 'is he part of the tree', 'he lives there now. leave him', 'how do you even decorate like that'] },
  crowd: { name: 'Group photo', hint: 'Three people or more', q: 1.2, say: ['looks like a fun party', 'was i not invited', 'why are they all running', 'everybody looks so active', 'the back row is not looking at the camera'] },
  gary: { name: 'With Gary', hint: 'Gary', q: 0.7, say: ['linda.at.home: GARY', 'omg is that Gary', 'gary told us he was at the dentist', 'gary looks well', 'tell gary he owes me a ladder'] },
  chad: { name: 'With a celebrity', hint: 'Chad, who thinks this is his show', q: 1, say: ['who is the guy in the sunglasses', 'wait there are two of you', 'the one at the back is a bad lookalike', 'chad.buckmaster: THAT IS NOT ME'] },
  ranger: { name: 'With the authorities', hint: 'Officer Pam', q: 0.9, say: ['are you in trouble', 'is that allowed', 'officer.pam: That is not allowed.', 'say hi to Pam'] },
  kyles: { name: 'Which one is real', hint: 'The two Kyles, in the suit', q: 1.2, say: ['{n} there is a MOOSE behind you', 'why is that moose wearing sneakers', 'the one at the back looks so real', 'what a majestic animal. behind you i mean'] },
  goose: { name: 'With him', hint: 'The goose', q: 1.4, say: ['oh no. him', 'do not turn your back on it', 'that goose took my sandwich in 2019', 'the goose has the better angle', 'i would delete this if i were you'] },
  bear: { name: 'Big dog', hint: 'A bear', q: 1.7, say: ['your dog is HUGE', 'what breed is he', 'is he friendly', 'good boy', '{n} that is not a dog'] },
  wolf: { name: 'So many dogs', hint: 'A wolf', q: 1.4, say: ['so many dogs', 'who walks them all', 'he is showing you his teeth. so sweet', 'adopt, do not shop'] },
  cow: { name: 'Date night', hint: 'A cow you have not met yet', q: 1, say: ['{n} there is a MOOSE behind you', 'do not move {n}', 'you two have the same nose', 'she looks interested', 'out of your league {n}'] },
  family: { name: 'Family portrait', hint: 'Your cow, or one of your calves', q: 1.1, say: ['beautiful family. who are they', 'the little one has your ears', 'well that is the holiday card done', 'he is getting so big. what is he'] },
  rival: { name: 'The other guy', hint: 'A rival bull', q: 1.3, say: ['{n} there is a moose behind you', 'back away SLOWLY {n}', 'now that is an ugly animal', 'he looks angry about something', 'imagine having that nose'] },
  camp: { name: 'Glamping', hint: 'At the campground', q: 0.7, say: ['how much per night', 'is there a pool', 'two stars. saw a moose', 'which one is your tent'] },
  cabin: { name: 'Somebody\'s porch', hint: 'At Gary\'s cabin', q: 0.8, say: ['linda.at.home: That is my porch.', 'lovely home', 'the CURTAINS', 'is that linda\'s porch'] },
  tower: { name: 'The view', hint: 'At the fire lookout', q: 0.8, say: ['what a view', 'your head is in front of it', 'stand further back. not that far', 'i can see my house'] },
  swim: { name: 'Pool day', hint: 'While swimming', q: 0.9, say: ['is it cold', 'who is holding the phone', 'where is the lifeguard', 'do you wash it with shampoo'] },
  blur: { name: 'Action shot', hint: 'At a full gallop', q: 0.6, say: ['hold still', 'where are you going', 'is this what running looks like', 'wait for me'] },
  golden: { name: 'Golden hour', hint: 'With the low sun behind you', q: 0.8, say: ['the LIGHT', 'no filter??', 'this is the one', 'frame it'] },
  night: { name: 'Low light', hint: 'After dark', q: 0.6, say: ['why do your eyes do that', 'go to bed {n}', 'flash off please'] },
  snow: { name: 'Winter look', hint: 'In the snow', q: 0.5, say: ['lovely coat. is it real', 'put a hat on', 'you will catch a cold'] },
  bald: { name: 'New haircut', hint: 'Without antlers', q: 0.9, say: ['love the haircut', 'who talked you into that', 'it will grow back', 'takes years off you'] },
  junk: { name: 'Accessories', hint: 'With four things stuck to your antlers', q: 0.9, say: ['so much going on up there', 'where did you get the hat', 'before you leave the house, take one thing off', 'is that my lawn chair'] },
  hurt: { name: 'Rough day', hint: 'With less than a third of your health', q: 0.8, say: ['are you ok', 'drink some water', 'you look how i feel', 'long night?'] },
};
/** Which one names the picture when several apply. */
export const ORDER = ['air', 'aimed', 'bear', 'goose', 'stuck', 'kyles', 'rival', 'wolf', 'oblivious', 'family', 'cow', 'crowd', 'chad', 'ranger', 'gary', 'down', 'swim', 'hurt', 'bald', 'golden', 'tower', 'cabin', 'camp', 'junk', 'blur', 'night', 'snow', 'face'];

/** Typed with a nose. */
export const CAPTIONS = ['jjjjjjjjjjjjjj', 'gggggggggh', '888888888', 'mmmmmmmmmmmmm', 'n', 'pppppppp[[[[', 'yyyyyyyyyy6', 'LLLLLLLLLLL', 'hhhhhhhhhhhjjj', 'ooooooooo0000', ',,,,,,,,,,', 'b', 'tttttttttt', 'wwwwwwwsssss', 'uuuuuuuuuuu', 'ffffffffffvvv'];
export const REPLIES = ['so true', 'needed to hear this today', 'say it louder', 'no notes', 'this. all of this', 'finally somebody said it', 'getting this tattooed', 'you always had a way with words {n}', 'took me a minute but yes', 'my therapist said the same thing', 'can you say this to my husband'];
export const MOM = ['Handsome as ever. Call me.', 'You never smile in these.', 'Is that what you are wearing?', 'Your father says hello.', 'Are you eating enough?', 'Stand up straight.', 'You have your uncle\'s nose.'];
export const AGAIN = ['we have seen this one', 'again?', 'you posted this already', 'different angle maybe'];
export const HANDLES = ['mark.from.work', 'brenda.bakes', 'kyle_not_that_kyle', 'soup_enjoyer', 'tina.m', 'deer_dad', 'grandpa_online', 'quiet.lake.living', 'big_hat_steve', 'night_shift_jo', 'paula.p', 'just_here_for_dogs', 'the_other_brenda', 'rodney.outdoors', 'unverified_doug', 'tax_guy_phil', 'fishing_with_fran', 'knitting.ninja', 'lost_in_ohio', 'ladder_mike'];

export const LINES = {
  got: ['He has a telephone now. It has a camera. We all know where this goes.', 'A telephone. It unlocked with his face. Nobody can explain that.'],
  chad: ['A better telephone. Two million people are about to meet him, and not one of them will notice.'],
  first: ['He has found the button.', 'He is not looking at the forest any more. He is looking at himself, in the forest.'],
  aimed: ['A rifle is pointed at him. He is checking his hair.', 'There is a time and a place. He disagrees.', 'He has been shot at all morning. He would like people to see it.'],
  air: ['The timing was not luck. I have watched him practise.', 'One of them is flying. The other one is posing.'],
  bear: ['The bear did not agree to this.', 'Behind him, a bear. In front of him, a telephone. He has chosen a side.'],
  rival: ['The other bull has been cropped out of better pictures than this.'],
  fans: { 1000: 'A thousand followers. None of them have asked about the antlers.', 10000: 'Ten thousand people follow him now. Out here it was never more than four.', 100000: 'A hundred thousand. A shoe company has been in touch. He has declined, twice, by eating the letter.', 1000000: 'A million followers. He has been asked to give a talk. It will be short.' },
  full: ['That is every picture there is. He may go back to being a moose.'],
  chadArrives: ['My engagement is up nine hundred percent. WHO is posting?', 'That is my phone. That is MY PHONE.', 'They think he is me. They think he is a BETTER me.', 'My mom liked his picture. My own mom.'],
};
/** First names for the account. "Two-Beer Terry" is Terry to his followers. */
export const firstName = (name) => { const w = String(name).replace(/^(Big|Two-Beer|Whispering|Officer|Uncle|Slippery|The|Cousin|Old|Other|Young|Little|Mister|Doctor)\s+/i, '').split(/'s\b|[\s,]+/)[0]; return w === 'Kyles' ? 'Kyle' : w; };
