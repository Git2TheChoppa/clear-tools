// What people say in situations only the hunter code knows about. Personal barks (alert, shoot, miss, launched, idle, back) live in
// content/hunters.js; a key added there wins over the ones here. A character with own lines for a key never borrows from `any`.
import { RADIO, AFTERMATH } from '../../content/banter.js';

export const WORDS = {
  any: {
    // --- before they know ---
    huh: ['What was that?', 'Did you hear that?', 'Hello?', 'Somebody there?', 'That was either a moose or my stomach.', 'Doug? Is that you, Doug?'],
    nothing: ['Just a bush.', 'It was a bush.', 'Squirrel. Big one.', 'Nature. Always doing something.', 'Definitely a bush.'],
    search: ['He was right here.', 'How do you lose a thousand pounds?', 'Come on out. Nobody is mad.', 'He is the size of a van. Where is he?', 'He went that way. Or that way.'],
    lost: ['Okay. It was a bush.', 'Gone. Like my twenties.', 'We tell nobody about this.', 'Maybe I imagined him.', 'New plan. Lunch.'],
    lostShot: ['It was a bush. I shot at a bush.', 'I am ninety percent sure that was a moose. Eighty.', 'The bush had it coming.'],
    tree: ['Big tree.', 'Nice tree.', 'Weird tree.', 'Is that tree breathing?', 'That tree smells like wet carpet.', 'They do not make trees like this any more.', 'Was that tree here before?', 'That tree needs a vet.', 'Ugly tree.', 'Huh. Fuzzy tree.'],
    bump: ['Pardon me, tree.', 'Excuse me. Oh. It is a tree.', 'Who puts a tree there?'],
    lean: ['No. Nothing out here. Just me and this tree.', 'I will wait right here. Nice and safe.', 'You are a good listener, tree.', 'If I were a moose, where would I be?', 'They say you never see the one that gets you.'],
    radio: RADIO,
    idle: ['Quiet out here.', 'My boots are wet already.', 'I read they are mostly blind.'],
    whistle: ['*whistling*', '*whistling, badly*'],
    snore: ['Zzz.', 'Zzz... five more minutes.', 'Zzz... objection...'],
    map: ['We are here. No. Here.', 'That blue bit is the lake. Or a stain.', 'It says you are here. How does it know?', 'North is up. So we go up.'],
    fish: ['Worms, eleven dollars. Fish, zero dollars.', 'They know I am here.', 'This is still hunting. It is wet hunting.', 'The fish finder found the fish. The fish left.', 'I told her I was hunting. I told him I was sick.', 'Nothing out here but me and the lake.'],
    bush: ['Got one! A real one!', 'Me and a wild moose. Very wild. Very leafy.', 'He is camouflaged. Look how good he is.'],
    orange: ['Careful. That one is wearing orange.', 'He has the hat. Is he one of ours?'],
    // --- shooting ---
    warn: ['HEY! MOOSE!', 'Over here, big guy!', 'Behind you!', 'Yoo-hoo! Venison!'],
    reload: ['Hang on. HANG ON.', 'Wrong pocket.', 'Time out. TIME OUT.', 'Which way do these go in?', 'One second. One second.'],
    fumble: ['Those are breath mints.', 'That is a lip balm.', 'Dropped it. Dropped it.', 'This is a battery.', 'These are for a different gun.'],
    blocked: ['Move! You are in the way!', 'Duck, will you?'],
    wobble: ['He is wobbling! Now! NOW!', 'He looks tired! So am I! Keep going!', 'It is working! Why is it working?', 'He is limping! So is Doug! Keep going!'],
    // --- when you come at them ---
    freeze: ['Oh.', 'Oh no.', 'Stay calm. Stay calm. Stay calm.', 'Okay. Okay. Okay. Okay.', 'Mom?'],
    run: ['AAAAAAAAH!', 'NOPE NOPE NOPE!', 'WHY IS IT SO FAST!', 'NOT THE BACK! NOT THE BACK!', 'HE IS GAINING!', 'I HAVE A DENTIST ON TUESDAY!'],
    dive: ['Ha! Missed!', 'Too slow! Ow.', 'I meant to do that.'],
    climb: ['Up up up up!', 'I am a squirrel. I am a squirrel.'],
    treed: ['I live here now.', 'Shoo! Go on! Shoo!', 'Is he still down there?', 'I can wait all day. I cannot wait all day.', 'Moose do not climb. Right? Right?'],
    throw: ['TAKE IT! TAKE THE GUN!', 'Have it! It is yours!', 'I do not even LIKE guns!'],
    big: ['I AM A BEAR!', 'I am very LARGE!', 'The video said look big!', 'BOO! ...Boo?'],
    hide: ['Take HIM! He is slower!', 'Not me! HIM!', 'He has a family! Sort of!'],
    cower: ['I am a rock. I am a rock.', 'Not the hat.', 'Can we talk about this?'],
    cornered: ['Water. Water. Moose.', 'There is nowhere to go. I picked it for that.', 'I just bought these boots.', 'Okay. In I go, then.'],
    trapped: ['WHOSE IS THIS? WHOSE IS THIS?', 'My good boot!', 'Who leaves these LYING around?'],
    please: ['No. No no no. We did this.', 'I am leaving. LOOK. I am leaving.', 'You already got me! It counted!', 'Not the back. Any side but the back.'],
    shove: ['Excuse ME.', 'Oof. Watch it.', 'Personal space!'],
    flinch: ['WHAT is that NOISE!', 'Okay! OKAY!', 'He is yelling! Why is he yelling!'],
    doom: ['NOPE. Absolutely not. Nope.', 'I quit! I QUIT!'],
    beast: ['BEAR? Nobody said BEAR!', 'Everything here is TEETH!'],
    flee: ['I am DONE. I am going to the car.', 'Golf. I am taking up golf.', 'Keep the permit!', 'This is not what the brochure said!'],
    keys: ['Keys. Keys. KEYS.', 'Open. OPEN. It is a push door.', 'Why do I have so many keys?'],
    // --- watching a friend go ---
    witness: ['I told him.', 'Oh my god. OH my god.', 'Did you SEE that?', 'That was a person.', 'Good height.', 'He never finished his coffee.', 'Nine point five.', 'Somebody got that on film, right?', 'He owed me forty dollars.'],
    treeWitness: ['He is IN the tree.', 'Can he stay there? Is that allowed?'], waterWitness: ['Can he swim? He cannot swim. Oh, he can swim.'],
    backup: ['Where is he? WHERE IS HE.', 'I heard screaming. LONG screaming.', 'Nobody does that to Dennis.', 'We are six people short. SIX.'],
    // --- after landing ---
    after: [...AFTERMATH, 'Ow.', 'I saw my house.', 'Do I still have a back?', 'I felt every inch of that.'],
    again: ['AGAAAAIN?!', 'I WAS LEAVINNNNG', 'OH COME ONNNNN', 'I ALREADY WENNNNT'],
    done: ['No. I am staying down here.', 'I live here now.', 'Go on without me.', 'I am moss. Leave me. I am moss.', 'You win. You win both times.', 'If anybody asks, I am a log.'],
    stuck: ['Hello? Hello from the tree.', 'Nobody panic. I am panicking.', 'Can somebody bring a ladder? And a lawyer?', 'I can see my truck from here.', 'There is a squirrel up here and he is furious.'],
    roof: ['I am on the roof. Do not ask.', 'Good view, actually.'],
    swim: ['Cold! COLD!', 'Something touched my leg.', 'There is a fish in my shirt.', 'My phone is in my pocket. My phone is in my POCKET.'],
    watch: ['Are they... dancing?', 'Give them some space.', 'I feel like we should not be here.'],
    duel: ['There are TWO of them.', 'Five dollars on the ugly one.'],
    triumph: ['I got him. I GOT HIM.', 'Somebody call my dad!', 'How... how do we carry this?'],
  },
  gary: {
    huh: ['Linda?', 'Hello? I have a permit.', 'Please be a squirrel.'], nothing: ['Just a bush. Good bush.', 'Oh, thank goodness. A bush.'],
    tree: ['Hello, tree.', 'You and me both, tree.', 'Even the trees look tired.'], lean: ['Four hundred and twelve dollars, tree.', 'You ever been married, tree?'],
    freeze: ['Oh. Oh no.', 'Hi.', 'Not the sandwich.', 'This again.'], cower: ['Sorry! Sorry. Sorry.', 'It was a gift! The gun was a gift!', 'I am so sorry about this.'], run: ['LINDAAAA!', 'I HAVE A PERMIT! I HAVE A PERMIT!'],
    fumble: ['Dropped it. Classic Gary.', 'That is the mustard.', 'Butterfingers.'], reload: ['Nobody move, please.', 'Sorry. Hang on. Sorry.'], recoil: ['Ow.', 'Wrong shoulder.', 'It kicks. Why does it KICK.'],
    wave: ['Oh, hey.', 'Morning.', 'You look well.', 'Oh. It is you. Hi.'], brace: ['Okay. Go on, then.', 'Lift with your legs.', 'Aim for the lake this time. It is softer.'], please: ['Again? Already?', 'Could we do Thursday instead?'], treed: ['Nobody tell Linda.', 'I brought nothing to eat up here.'],
    after: ['The sandwich is gone.', 'Linda is going to be so nice about this.', 'That is the other arm, then.', 'Same time tomorrow?', 'My insurance has a loyalty card.'], again: ['THIS SEEMS PERSONALLLL', 'I WAS SAYING SORRYYYY'],
    triumph: ['I did it? I did it. Linda? LINDA!', 'Oh. Oh, I feel terrible.'], witness: ['That is my spot! He took my spot!', 'You get used to it.', 'Bend your knees! BEND YOUR KNEES!'],
  },
  terry: {
    huh: ['Who ordered a moose?', 'Hello, ground people?'], ram: ['Whoa. WHOA. Earthquake.', 'Easy! I am FULL!', 'Who is shaking the house?'], cling: ['WHERE IS MY CHAIR!', 'WHO TOOK THE CHAIR!', 'This tree and I are very close now.', 'My cooler. Is my cooler all right?', 'I am FINE. Everything is FINE.'], slide: ['Eeeeeeeeeeee...', 'Going down. Going down. Hot. HOT.'], below: ['Hey. No hiding under me.', 'Here. This one is on me.', 'I can hear you down there. Both of you.'],
    after: ['Did I spill it?', 'Ten out of ten. Again.', 'The ground came up out of nowhere.'], reload: ['Bullets go in the... yep.', 'One for the gun. One for Terry.'], lost: ['There were two. Now there are none. Weird.'],
  },
  chad: {
    vlog: ['Chat, say hi to the wilderness.', 'Day one of surviving. The car is right there.', 'Chat says behind me. Very funny, chat.', 'We are SO off grid. Four bars.', 'This is raw. This is real. Take nine.', 'Drone, get my good side. Trick question.'],
    tripped: ['We keep that in.', 'Cut that. CUT that.', 'The ground is so uneven out here, chat.'],
    pose: ['Moose in the back. Smile!', 'Get this. GET THIS.', 'Hold it. Good side. Hold it.'], freeze: ['Is this live? Is this LIVE?'], reload: ['Crossbows are more cinematic.', 'Talk amongst yourselves, chat.'],
    huh: ['Chat, did you hear that?', 'That is fine. That is ambience.'], nothing: ['False alarm, chat. It was a plant.'], run: ['END STREAM! END STREAM!'], after: ['Did we get the audio?', 'Nobody clip the crying.', 'Chat, am I dying? Put a one for yes.'], again: ['TAKE TWOOOOO'],
    triumph: ['And THAT is content!'], witness: ['Please say you got that. Chat, please.', 'Nine million views. Easy.'],
  },
  caller: {
    huh: ['Is that... is that him?'], peek: ['That is it. She likes you.', 'Closer, handsome.'], decoy: ['DORIS! NO!', 'Eleven coats of paint! ELEVEN!'], behind: ['There is something breathing on me.', 'That is a wet nose, is it not.'],
    after: ['She talked to me, you know.', 'I am keeping the horn.', 'It was love. You all saw it.'], lost: ['Come back. I was being vulnerable.'],
  },
  dale: {
    stagger: ['My HAT.', 'Was that a hug?', 'Dale felt that. A little.'], tickle: ['Cute.', 'That tickles.', 'You done?'], hold: ['COME ON THEN!', 'I EAT SALAD LIKE YOU!'], reload: ['Reloadin.', 'Hold on. Dale has thick fingers.'], huh: ['Dale heard that.'],
    after: ['Dale flew.', 'Dale would like a minute.', 'Nobody saw that.'], witness: ['Skinny ones go far.', 'He weighed nothing. Look at him go.'], again: ['PUT DALE DOWWWWN'], flee: ['Dale is not running. Dale is leaving.'], triumph: ['And THAT is why you do not skip breakfast.'],
  },
  kyles: {
    moo: ['Moo.', 'Moo? ...Moo.', 'Moo moo. I am eating grass.', 'Moo. Nice evening. Moo.'], inside: ['Left, Kyle. LEFT.', 'It is so hot in here, Kyle.', 'Something smells like moose, Kyle.'], unzip: ['NOW, KYLE! UNZIP!', 'SURPRISE! Kyle, the zip is stuck. KYLE.'],
    after: ['Kyle?', 'We are not getting the deposit back.', 'Next year I am the front.'], again: ['NOT AGAIN, KYYYYLE'],
  },
  deb: {
    huh: ['Mm.'], nothing: ['Mm.'], search: ['...'], lost: ['Good.'], near: ['Took you long enough.', 'You walk loud.', 'I had you at breakfast. I was being polite.'], stagger: ['Fair.', 'Noted.'], reload: ['...'], after: ['Good angle.', 'See you next year.', 'Do not tell the others.'],
    again: ['RUUUUDE'], triumph: ['Hm.'], witness: ['Mm.', 'Elbows in, Dennis.'], warn: ['Look left.'],
  },
  ranger: {
    huh: ['Is that him? That is him.'], order: ['Sir, put the antlers down.', 'Sir, this is a designated quiet area.', 'Please return to your habitat, sir.', 'Sir. This is your second warning. It is also the last one.'], warn: ['SIR! Behind you, sir!'],
    big: ['Step back, sir. Step BACK, sir.'], down: ['There we go. Shhh.', 'Big sleep for the big boy.'], paperwork: ['Height: yes. Weight: also yes.', 'Under "attitude" I am putting "moose".', 'Who tagged you last? This is a cat tag.'], up: ['Oh. You are up.', 'That was supposed to be six hours.'],
    after: ['That is assault on a county employee.', 'I am not mad. I am writing this down.'], reload: ['One moment, sir.', 'There is a form for this.'], witness: ['That is going on his record.', 'Is he insured? Is anybody here insured?'], triumph: ['He is just sleeping. He is... oh.'],
  },
  tracker: {
    track: ['Fresh.', 'Big front left. That is him.', 'Walking. Then thinking. Then walking.', 'He stopped here. He was wondering about something.', 'Thirteen minutes. He dawdles.'], kneel: ['Still warm.', 'Tastes like Tuesday.', 'Willow. Birch. Regret.'], water: ['Took to the water. Clever boy.'],
    trap: ['And that goes there.', 'Do not tell the county.'], behind: ['Wait. These go behind m-', 'Hold on. These are getting fresher.'], huh: ['Hm.', 'There is that smell.'], after: ['Textbook.', 'I taught him that.'], reload: ['Patience.', 'Steady hands.'], lost: ['He will be back. They circle.'], triumph: ['Hell of an animal.'],
  },
  poacher: {
    huh: ['Is that a badge? Tell me that is not a badge.'], after: ['I fell. That is my statement.', 'I was never here. I was up there, mostly.'], reload: ['Shh. Quiet bullets.', 'Come on, come on.'], lost: ['Saw nothing. Shot nothing.'], flee: ['Wrong forest. My mistake.'], witness: ['I do not know that man.', 'I never met him.'],
  },
  camper: {
    delight: ['Aww! Look at his little beard!', 'I am going to pet him. Can I pet him?', 'Smile! Smile, sir!', 'Is he included with the site?', 'He is so lifelike.', 'Do the antlers come off?'], huh: ['Was that a loon? Is that what loons do?'], freeze: ['He is bigger than the brochure.', 'Is there a number I can call?'],
    run: ['LEAVE THE TENT! LEAVE THE TENT!', 'I AM RELAXING! I AM RELAXING!'], occupied: ['Occupied!', 'Nobody is in here!', 'There is no one in this tent!'], cooler: ['I am just getting the cooler. Do not get up.', 'Not the potato salad. Take anything else.'],
    after: ['I want to speak to the manager of the forest.', 'The website did NOT mention this.', 'And we paid for the extra night.'], witness: ['Was that Denise? DENISE?', 'Is that an activity? Do we sign up?', 'He paid extra for the view.'],
  },
};
/** Said when the distance is known. */
export const RATINGS = [(n) => `${n} metres. Easy.`, (n) => `Call it ${n} metres.`, (n) => `${n} metres. I have had shorter commutes.`, (n) => `${n} metres! That beats Craig.`];
