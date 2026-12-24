// What happens when one moose holds the whole valley. The front page has the same shape as press.js frontPage().
export const MAYOR = {
  second: ['Two meadows. Nobody has ever held all eight. There is no rule against it. Somebody checked.'],
  half: ['Half the valley answers to him. The town council has asked for a map, and then for a drink.'],
  all: ['Every meadow in the valley is his. The town has called a meeting. The moose is on the ballot. Nobody will say who put him there.'],
  barks: ['Mr. Mayor. Nothing personal.', 'I voted for you!', 'I did NOT vote for you, and I want you to know that.', 'Is this about the parking thing?', 'With respect, Your Honor, hold still.', 'We can talk about this, Mr. Mayor.', 'I have a question about zoning.', 'You said there would be a new library!'],
  issued: 'Issued by the Lake Moosehead Sheriff, who now reports to him',
  page: (run, day, base) => ({
    ...base, weather: 'Clear, with a mandate', headline: `${run.name} elected mayor`, deck: 'Ran unopposed. Everybody else just ran.',
    lead: [
      `The town of Lake Moosehead has a new mayor, and he is standing in the road. ${run.name}${run.year > 1 ? `, ${run.year} years old,` : ''} holds all eight territories, ${run.stats.hunters} hunters and the front lawn of Town Hall. He took the oath by looking at it.`,
      'Turnout was high. So were several voters, who watched from trees. The count finished at nine. The mayor finished the flower beds at ten.',
      'His platform, as far as anybody can tell, is salt.',
    ],
    side: [
      { title: 'First day in office', body: 'The mayor closed Sawmill Road at noon by lying down on it. It remains closed. Nobody has asked him to open it.' },
      { title: 'Town Hall doors', body: 'To be widened. Then widened again.' },
      { title: 'Hunting season', body: 'Goes ahead as planned. "It would be strange to stop now," said the sheriff.' },
    ],
    quote: { text: 'He listens. He does not blink, but he listens.', by: 'Gary, 412 dollars poorer' },
    classifieds: ['For sale: campaign signs for the other fellow. Unused.', 'Wanted: interpreter, moose to English. Start today.', 'Found: one ballot box, chewed.', 'Free to a good home: my seat on the council.'],
    ad: { title: 'Dale\'s Bait & Tackle', body: 'Official supplier of apologies to the mayor.' }, nextHeadline: 'Mayor still in road',
  }),
};
