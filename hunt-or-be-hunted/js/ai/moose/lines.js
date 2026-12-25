// Lines for moments only this module knows about. The general pools (COW, CALF, RIVAL) live in content/moose.js.
export const BULL = {
  insult: ['That is what I thought.', 'Good talk.', 'Keep walking, antlers.', 'Mind the tree on your way out.'],
  flee: ['Faster! You are nearly brave!', 'Tell the lake I said hello.'],
  again: ['Back already?', 'You again. With the same face.', 'Did you practise?'],
  ambush: ['Excuse me?!', 'I was EATING.', 'We do a staring part first.'],
  bodyHit: ['Was that a PERSON?', 'Did you just throw a man at me?', 'He has a hat on. Why does he have a hat on.'],
  dodge: ['Hold still.', 'That tree was not there yesterday.'],
  /** The first time anybody stares at you, he explains the rules. */
  offer: ['You can leave. Or you can come closer. One of those is a mistake.', 'Walk away. Or shout something, like a bull.'],
  bored: ['I am going to take that as a yes.', 'Fine. I will start.'],
  betray: ['I was HELPING.', 'We had a TRUCE.'],
  interrupt: ['Do you mind? We are in the middle of something.', 'Excuse me. This is a private fight.', 'Hold that thought.'],
  resume: ['Right. Where were we.', 'Sorry about that. Continue.', 'Anyway.'],
  approve: ['Nice form.', 'Clean. Very clean. Anyway.'],
  lost: ['Where did he go? He was right there.', 'Coward. Anyway.'],
};
export const COWS = {
  /** Last line of her scent: how strong you will have to smell. Easy, middling, particular. */
  standards: ['Not picky.', 'Likes mud on a bull.', 'Very high standards. Muddy ones.'],
  fast: ['Slower. I am not a bus.', 'Walk. Like a gentleman.', 'Whatever this is, no.'],
  behind: ['I kick backwards. Just so you know.', 'From the FRONT, please.'],
  /** {dir} is the way to the nearest wallow. */
  nearly: ['Nearly. One more puddle. {dir}.', 'There is something there. More of it. Mud is {dir}.', 'I almost looked up. Go and roll in something. {dir}.'],
  soap: ['You smell like soap. There is mud to the {dir}. Use it.', 'No. Mud first. {dir} of here.', 'Clean? In THIS economy? Mud. {dir}.'],
  curious: ['Hm.', 'You may continue walking.', 'Oh. That is a lot of mud. Go on.'],
  /** {name} is the hunter who fired. */
  ruined: ['I was having a nice time, {name}.', 'We were DANCING, {name}.', '{name}. I see you, {name}.'],
  kicked: ['I said we were dancing.', 'He had that coming.', 'Where were we.'],
  hurt: ['Really.', 'I am going to remember that.', 'That was my good hip.', 'I am standing right here. I am a MOOSE.'],
  cheer: ['He does that a lot.', 'I was not worried. I was chewing.'],
  console: ['You looked very brave. Briefly.', 'We can live somewhere else.'],
  defend: ['Not that one.', 'Back. Up.'],
};
export const CALVES = {
  born: ['Hello. Are you a tree?', 'I have four of these. Is that normal?', 'Is this all of it?'],
  proud: ['DAD. DAD. DID YOU SEE.', 'I did a hunter!', 'He went UP, Dad.', 'That was ME. I did THAT.'],
  again: ['Again!', 'Do it again!'],
  charge: ['Fear me.', 'Vroom.', 'I am also a truck.'],
  shrub: ['I am a shrub.', 'Nobody can see me. I am wood.'],
  scared: ['Dad?', 'DAD.', 'Dad, it is a very big dog.', 'I do not like this one.'],
  cornered: ['DAD! DAAAAD!', 'DAD, IT IS IN THE WAY.', 'DAD. NOW, PLEASE.'],
  safe: ['I was not scared.', 'I was about to win.', 'I looked him right in the knee.', 'Can we not tell Mum.'],
  frog: ['It is looking at me.', 'He jumped. I also jumped.', 'I licked a frog.'],
  mushroom: ['This one smells like feet.', 'I am not going to eat it. I ate it.'],
  butterfly: ['Come back! I just want to lick you!', 'It will not hold still.'],
  snow: ['I ate some of the sky.', 'It is all falling down. Should we tell somebody?', 'It melted. We were friends.'],
  zoom: ['MY LEGS ARE DOING IT AGAIN.', 'I cannot stop! I do not know how!'],
  stump: ['I beat that tree.', 'The tree started it.'],
  goodbye: ['I am going to go and be large somewhere.', 'I am getting my own lake.', 'Thanks for the knees.'],
};
