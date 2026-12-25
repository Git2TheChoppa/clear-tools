// Lines for moments only this module knows about. The general pools (COW, CALF, RIVAL) live in content/moose.js.
export const BULL = {
  insult: ['That is what I thought.', 'Good talk.', 'Keep walking, antlers.', 'Mind the tree on your way out.'],
  flee: ['Faster! You are nearly brave!', 'Tell the lake I said hello.'],
  again: ['Back already?', 'You again. With the same face.', 'Did you practise?'],
  ambush: ['Excuse me?!', 'I was EATING.', 'We do a staring part first.'],
  bodyHit: ['Was that a PERSON?', 'Did you just throw a man at me?', 'He has a hat on. Why does he have a hat on.'],
  /** You are not on his list yet. */
  small: ['Finish your milk.', 'I am going to pretend I did not see you.', 'Grow a bit. Then we talk.', 'Is your mother here?'],
  /** You are standing in the lake. */
  water: ['Come out. I can wait.', 'I am not getting my knees wet for this.', 'You will have to come out some time. You are a moose.'],
  /** His first point. */
  scored: ['That one was mine.', 'Do you want to sit down?', 'You are supposed to move.', 'I felt that in MY neck.'],
  /** The first run of your life stops in front of your nose until you find the button. He helps. */
  hint: { mouse: ['The long key. Press it.'], touch: ['Tap the hoof.'], pad: ['The A button.'] },
  restart: ['Fine. I will start again.'],
  /** Why you are lying there. Only in your first few defeats. */
  whyStill: ['You can step aside, you know.', 'I run straight. You can MOVE.'],
  whyEarly: ['You jumped. I had barely left.', 'Wait for me. THEN jump.'],
  whyPush: ['Push when I breathe.', 'I have to breathe sometimes. Use that.'],
  whyOpen: ['I was stuck. That was your turn.', 'My antlers were in the GROUND. Where were you?'],
  whyTaps: ['Hold it. Then let go.', 'That was a nudge. Hold it longer.'],
  interrupt: ['Do you mind? We are in the middle of something.', 'Excuse me. This is a private fight.', 'Hold that thought.'],
  resume: ['Right. Where were we.', 'Sorry about that. Continue.', 'Anyway.'],
  lost: ['Where did he go? He was right there.', 'Coward. Anyway.'],
};
export const COWS = {
  /** Last line of her scent. Easy, middling, particular. */
  standards: ['Not picky.', 'Likes a bull with manners.', 'Very high standards. Has met you anyway.'],
  /** You came at a full gallop. This is said to somebody lying on his back. */
  arrived: ['You have arrived.', 'You ran into my foot. Both of them.', 'That was a hello, I assume.', 'There is a front. It is the end with the face.', 'I kick backwards. Now you know.', 'Did you see any bogs from up there?', 'Most of them wave.', 'You are back. That was quick.'],
  /** And this to somebody who has learned to land on his feet. */
  again: ['Again with the running.', 'You are getting better at landing.', 'We could also just talk.', 'Is this going to be our thing?', 'My foot missed you.'],
  /** She has had to kick you in the middle of a sentence. */
  resume: ['Where were we.', 'Anyway. This.', 'As I was saying.'],
  /** You managed to stop, with your nose about a hand away from hers. */
  skid: ['Oh. Brakes.', 'That was close. Do it closer.', 'You have grass on your knees.', 'And here you are.', 'Were you going to stop? You looked undecided.'],
  /** You walked up like anybody would. */
  met: ['Hello. You are standing on my lunch.', 'Oh. It walks, too.', 'You can come closer. I have eaten.', 'Well? Do you do anything?', 'I know who you are. Everybody can hear you.'],
  /** You stood there until she came. */
  came: ['You are standing on it.', 'I was coming this way anyway.', 'You are very good at standing.', 'Are you stuck?'],
  /** You bellowed, so here she is. */
  called: ['You shouted.', 'WHAT.', 'I was two bogs away. This had better be good.', 'Was that you, or the lake?', 'You called?'],
  /** Somebody else is pointing something at you. */
  behind: ['Behind you, dear.', 'I would look at the man first.', 'There is a gun in our conversation.'],
  /** {name} is the hunter who fired. */
  ruined: ['I was having a nice time, {name}.', 'We were DANCING, {name}.', '{name}. I see you, {name}.'],
  kicked: ['I said we were dancing.', 'He had that coming.', 'Where were we.', 'No manners. And now he has a dent.', 'And one, two, three.'],
  hurt: ['Really.', 'I am going to remember that.', 'That was my good hip.', 'I am standing right here. I am a MOOSE.', 'Wrong species, dear.', 'I am the one you LIKE.', 'We are going to talk about this. Tonight.', 'I have kicked bulls for less. I have kicked you.', 'Glasses. I am only going to say it once.'],
  cheer: ['He does that a lot.', 'I was not worried. I was chewing.', 'Fine. That was a little bit impressive.', 'He is going to be like this all evening.', 'Did he win? He is walking like he won.', 'That is my idiot.', 'I have seen him lose to a gate.'],
  console: ['You looked very brave. Briefly.', 'We can live somewhere else.', 'You won the first two seconds.', 'I did not see any of it. I saw all of it.', 'It was a silly meadow.'],
  defend: ['Not that one.', 'Back. Up.', 'Pick on somebody with fewer legs.', 'He is not much, but he is ours.', 'That was the polite hoof.', 'Do I look like a deer to you?', 'Shoo. SHOO.', 'I have three more of these.', 'Nobody eats anybody while I am chewing.', 'Go home. You are basically a dog.', 'Down. DOWN. Bad.', 'I was in the middle of a leaf.', 'That one bounced.', 'Try the next valley.', 'We are closed.', 'You again? I had just sat down.', 'That is my child. That is also my foot.', 'I have had teenagers. You do not scare me.', 'Is this how your mother raised you?', 'Next.', 'And take your friends.'],
  /** You called and there is somebody to fetch. */
  fetch: ['That one? Fine.', 'The one with the hat? All right.', 'I was sitting down.', 'Hold my leaf.', 'Him? He has not even eaten.', 'Coming, coming.', 'You could also walk, dear.'],
  /** Your first evening together. Somebody small has just come out from behind her. */
  forgot: ['Did I not mention him?', 'He comes with me.', 'I may have left something out.'],
  /** You have thrown the calf. */
  where: ['Where is the calf?', 'Was that the calf?', 'Not the calf, dear. Fine. Once.', 'Did he have his hat on?', 'He gets that from your side.'],
  /** You called, and there is nobody about. */
  yours: ['That one is yours.', 'I do not do that one.', 'He looks expensive. You go.', 'I will watch. I am good at watching.'],
  nobody: ['There is nobody there, dear.', 'Who? Where?', 'You are pointing at a bush.'],
  /** She has only just done one. */
  chewing: ['Let me chew first.', 'I have only got the two legs back there.', 'In a minute.'],
};
/** The game with somebody else's body. Hers unless it says otherwise. */
export const RALLY = {
  /** The first one of a life. Always this. */
  debut: ['You dropped this.'],
  opening: ['Is this yours?', 'Somebody left this lying here.', 'We do not litter in this valley.', 'You forgot one.', 'I believe this is yours.', 'He was under my tree.', 'This one still has a boot on.'],
  insist: ['I insist.', 'No, after you.', 'You had him first.', 'I could not possibly keep him.', 'He is getting squeakier.', 'What would I do with him?', 'I have nowhere to put him.', 'No, no. Guests first.', 'He suits you.', 'And back to you.', 'I have one at home.', 'Take him. Please.', 'He is not even my size.', 'Manners.'],
  /** After seven or so. */
  still: ['We could do this all day.', 'He has stopped screaming. Is that good?', 'I think he is asleep.', 'Does anybody want him? Anybody?', 'My mother used to do this with a fox.', 'Eventually he will have to eat.'],
  missed: ['He was right THERE.', 'Finally. A bull with manners.', 'Oh, you are keeping him. Fine.', 'We will say it was the wind.', 'That was a good pass, dear.', 'You closed your eyes.', 'And he was so nearly home.'],
  /** You sent him off for good. */
  home: ['That one was for keeps.', 'Well. He is somebody else\'s now.', 'I would have brought him back, you know.', 'He will be late for supper.', 'I can still hear him.', 'Do not look at me. I am not getting THAT one.'],
  /** Somebody took it as a compliment. */
  joined: ['Nobody ever gave one back before.', 'You have manners. I am coming with you.', 'I like you. You share.', 'Good. I hate playing alone.'],
  /** Bolted to the ground, too heavy, or two people in one coat. */
  stuck: ['Heavy. What do they feed him?', 'This one is attached to something.', 'He does not want to. You do it.', 'That was his hat. The rest is yours.'],
  /** Him. Upside down, in the first pass of a life, for as long as it takes. */
  waiting: ['Any time you like.', 'I can wait. I have no choice.', 'It is very quiet up here.', 'You have something in your teeth.'],
  man: ['Hello again.', 'Could ONE of you keep me?', 'I can see my truck. Again.', 'Left a bit. LEFT A BIT.', 'We have not met. I am {name}.', 'NOT THE FACE!', 'I have a TRUCK! Take the TRUCK!', 'Is there a third moose?', 'I just got DOWN!', 'Wait wait wait wait', 'Not HER again!', 'I am going to be SICK!'],
  manLong: ['Who is winning?', 'I think I like it.', 'Can we do one with a landing?', 'What time is it?', 'Tell my wife I am a ball now.', 'I have decided to be a bird.', 'This is better than work.'],
  /** Somebody who sees his friend go over for the third time. */
  friend: ['Hold fire! That is {name}!', 'Was that {name}?', '{name}! Are you all right? He waved.', 'Do not shoot, you will hit {name}!'],
};
export const CALVES = {
  born: ['Hello. Are you a tree?', 'I have four of these. Is that normal?', 'Is this all of it?'],
  proud: ['DAD. DAD. DID YOU SEE.', 'I did a hunter!', 'He went UP, Dad.', 'That was ME. I did THAT.', 'I used my WHOLE HEAD.', 'He is in a BUSH, Dad. I put him in a BUSH.', 'Can I have antlers NOW?', 'You were right. You just do not stop.'],
  again: ['Again!', 'Do it again!', 'Now do the big one!', 'He SPUN, Dad. He SPUN.', 'Higher!', 'Dad! He forgot his hat!', 'What did he say? Was it a word?', 'Do ME! Do ME!', 'Can we keep one?', 'I want to do one!', 'That one touched a cloud!', 'He waved! I waved back!', 'Is he coming back down?', 'How do you pick which one?', 'He left his boots!', 'I counted to three. He was still up!', 'Mom! Dad did it again!'],
  charge: ['Fear me.', 'Vroom.', 'I am also a truck.'],
  shrub: ['I am a shrub.', 'Nobody can see me. I am wood.'],
  scared: ['Dad?', 'DAD.', 'Dad, it is a very big dog.', 'I do not like this one.', 'It is looking at my legs.', 'I would like to be picked up.', 'Dad, it called me lunch.', 'It has the same face as the goose.', 'Dad, can I stand under you?', 'It is walking like it is not coming here.', 'I am very small today.'],
  cornered: ['DAD! DAAAAD!', 'DAD, IT IS IN THE WAY.', 'DAD. NOW, PLEASE.', 'DAD, IT IS NOT A DOG.', 'I AM BEING VERY LARGE AND IT IS NOT WORKING.', 'DAD, IT HAS A LOT OF TEETH. A LOT.', 'DAD, I TRIED BEING A TREE.', 'DAD, THEY ARE NOT SHARING.', 'DAD, WHAT DID YOU SAY ABOUT WOLVES?', 'DAD, I SAID PLEASE.', 'DAD, IT IS DOING THE SMILE.', 'DAD, HOW DO I LOOK BIGGER?', 'DAD, I TOLD IT YOU ARE MY DAD.', 'DAD, IT SAYS IT IS HUNGRY TOO.', 'DAD, MY ANTLERS HAVE NOT COME YET.', 'DAD, THEY HAVE FRIENDS.', 'DAD, DO NOT FINISH YOUR LUNCH FIRST.', 'DAD, IT DID NOT LIKE MY ROCK.'],
  safe: ['I was not scared.', 'I was about to win.', 'I looked him right in the knee.', 'Can we not tell Mom.', 'It was scared of me. A bit of me.', 'I let it live.', 'Did you see how I stood there?', 'I softened it up for you.', 'I was counting its legs. There were four.', 'Next time I will do the other end.', 'I would like to go home now. I was very brave, and I would like to go home.'],
  frog: ['It is looking at me.', 'He jumped. I also jumped.', 'I licked a frog.'],
  mushroom: ['This one smells like feet.', 'I am not going to eat it. I ate it.'],
  butterfly: ['Come back! I just want to lick you!', 'It will not hold still.'],
  snow: ['I ate some of the sky.', 'It is all falling down. Should we tell somebody?', 'It melted. We were friends.'],
  zoom: ['MY LEGS ARE DOING IT AGAIN.', 'I cannot stop! I do not know how!'],
  stump: ['I beat that tree.', 'The tree started it.'],
  /** He came with her. */
  stepdad: ['Hello, Mister. Are you the new dad?', 'Are you the new one?', 'Hello. I am included.'],
  /** Turns his back to you, looks over his shoulder. */
  me: ['Do ME! Do ME!', 'Me next!', 'Now me! Like the man!', 'I am ready. I am SO ready.', 'Do me! To the MOON!'],
  /** The first time you do. */
  dad: ['Again, Dad! I mean Mister.'],
  /** And after that. */
  flew: ['AGAIN!', 'I saw my HOUSE!', 'I was a BIRD, Dad!', 'I saw the top of a TREE!', 'My legs are still up there!', 'Higher! There was a cloud!', 'Mom! MOM! I was in the SKY!', 'I swallowed a bug! AGAIN!'],
  air: ['WHEEEEEEEE!', 'I AM A GOOOOOOSE!', 'LOOK, MOM! NO GROUND!', 'WAAAAAAHOOOOO!', 'I CAN SEE EVERYTHING!'],
  /** You missed the man. He did not. */
  /** You ran into him. He was standing there on purpose. */
  rammed: ['I was not READY! AGAIN!', 'That was a SURPRISE one!', 'You did not say GO!'],
  /** He has seen somebody he would like to be thrown at. And then he was. */
  at: ['Mister. At HIM.', 'Throw me at THAT one!', 'That one looks soft.'],
  hit: ['I hit him with ME!', 'He was soft!', 'STRIKE! What is a strike?'],
  caught: ['I GOT HIM, DAD! With my FACE!', 'MINE! I mean yours!', 'He landed on me! AGAIN!', 'I helped!', 'You dropped him, Dad!'],
  goodbye: ['I am going to go and be large somewhere.', 'I am getting my own lake.', 'Thanks for the knees.'],
};
/** The dance (game/court.js). */
export const DANCE = {
  /** The first dance waits for you. She helps. */
  hint: { mouse: ['A is left. D is right.'], touch: ['The one that is lit up.'], pad: ['Left stick. Left hoof.'] },
  other: ['Other left.', 'Your other left.', 'That is my left.'],
  yours: ['Fine. I will do both parts.', 'I will do yours.', 'Just stand there. You are good at that.'],
  /** Two beats that are hers. */
  solo: ['Wait.', 'This part is mine.', 'Watch the legs.', 'And hold.', 'Do not help.', 'My mother taught me this one.'],
  butted: ['I was not finished.', 'MY part.', 'You interrupted the leg.'],
  /** Then she turns round, and you know what that means. */
  lost: ['No. Hold still.', 'That was my hoof. This is my other one.', 'Come here. Closer. Stand there.', 'I am going to count to one.'],
  retry: ['Better. Now again, with your feet.', 'That one had rhythm. Once more.', 'Now that you are awake.', 'From the top.'],
  /** The third time. */
  stop: ['Stop. Please. I will come with you if you stop.'],
};
