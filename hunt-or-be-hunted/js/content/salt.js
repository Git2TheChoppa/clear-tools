// Winter roads are salted, so the cars are too. A park in Canada once put up signs that said "Do not let moose lick your car". They were not joking, and neither are we.
export const SALT = {
  first: ['Road salt. The cars bring it to him. He finds that very thoughtful.', 'He is licking a truck. There is a sign about this. The sign is real.'],
  again: ['He is being very thorough around the headlights.', 'It has not been this clean since the dealership.', 'He has moved on to the mirror. He likes what he sees.', 'He is doing the doors now.', 'He has reached the bumper. He has slowed down to enjoy it.'],
  stuck: ['It is eleven degrees. The truck is made of metal. He has just put those two facts together.', 'His tongue is stuck. Technically he is now wearing a truck.', 'Nobody move. He would like to, but he cannot.'],
  free: ['He has most of it back.', 'There. That sound will stay with me.', 'He will taste truck until spring.'],
  alarm: ['The alarm is for him. He believes it is applause.', 'It is making a noise now. He did not expect it to enjoy this.'],
  label: (name) => `Lick ${/'s |’s /.test(name) ? '' : 'the '}${/'s |’s /.test(name) ? name : name.toLowerCase()}`, pull: 'Pull your tongue off', smell: 'Road salt. On a car',
  owner: ['Is he... is he LICKING it?', 'That is a LEASE!', 'I just had it DETAILED!', 'Get your tongue OFF my truck!', 'There was a SIGN about this!', 'My insurance will never believe me!', 'HEY! That is not a popsicle!'],
  toast: 'Salted. Faster, and hard to tire, for a minute',
};
