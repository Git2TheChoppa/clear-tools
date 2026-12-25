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
  /** Last line of her scent: how strong you will have to smell. Easy, middling, particular. */
  standards: ['Not picky.', 'Likes mud on a bull.', 'Very high standards. Muddy ones.'],
  fast: ['Slower. I am not a bus.', 'Walk. Like a gentleman.', 'Whatever this is, no.', 'There is a speed for this. It is not that one.', 'I heard you coming since Tuesday.'],
  behind: ['I kick backwards. Just so you know.', 'From the FRONT, please.', 'The front is the end with the face.'],
  /** {dir} is the way to the nearest wallow. */
  nearly: ['Nearly. One more puddle. {dir}.', 'There is something there. More of it. Mud is {dir}.', 'I almost looked up. Go and roll in something. {dir}.'],
  soap: ['You smell like soap. There is mud to the {dir}. Use it.', 'No. Mud first. {dir} of here.', 'Clean? In THIS economy? Mud. {dir}.'],
  curious: ['Hm.', 'You may continue walking.', 'Oh. That is a lot of mud. Go on.'],
  /** {name} is the hunter who fired. */
  ruined: ['I was having a nice time, {name}.', 'We were DANCING, {name}.', '{name}. I see you, {name}.'],
  kicked: ['I said we were dancing.', 'He had that coming.', 'Where were we.', 'No manners. And now he has a dent.', 'And one, two, three.'],
  hurt: ['Really.', 'I am going to remember that.', 'That was my good hip.', 'I am standing right here. I am a MOOSE.', 'Wrong species, dear.', 'I am the one you LIKE.', 'We are going to talk about this. Tonight.', 'I have kicked bulls for less. I have kicked you.', 'Glasses. I am only going to say it once.'],
  cheer: ['He does that a lot.', 'I was not worried. I was chewing.', 'Fine. That was a little bit impressive.', 'He is going to be like this all evening.', 'Did he win? He is walking like he won.', 'That is my idiot.', 'I have seen him lose to a gate.'],
  console: ['You looked very brave. Briefly.', 'We can live somewhere else.', 'You won the first two seconds.', 'I did not see any of it. I saw all of it.', 'It was a silly meadow.'],
  defend: ['Not that one.', 'Back. Up.', 'Pick on somebody with fewer legs.', 'He is not much, but he is ours.', 'That was the polite hoof.', 'Do I look like a deer to you?', 'Shoo. SHOO.', 'I have three more of these.', 'Nobody eats anybody while I am chewing.', 'Go home. You are basically a dog.', 'Down. DOWN. Bad.', 'I was in the middle of a leaf.', 'That one bounced.', 'Try the next valley.', 'We are closed.', 'You again? I had just sat down.', 'That is my child. That is also my foot.', 'I have had teenagers. You do not scare me.', 'Is this how your mother raised you?', 'Next.', 'And take your friends.'],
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
  goodbye: ['I am going to go and be large somewhere.', 'I am getting my own lake.', 'Thanks for the knees.'],
};
