// What happens when one moose holds the whole valley. The front page has the same shape as press.js frontPage().
export const MAYOR = {
  second: ['Two meadows. Nobody has ever held all eight. There is no rule against it. Somebody checked.', 'Two of eight. No moose has ever held the whole valley. The council has never had to think about what happens then.', 'Two meadows. Six more, and the town has to write a new rule.', 'Two meadows out of eight. The other six have been told.'],
  half: ['Half the valley answers to him. The town council has asked for a map, and then for a drink.', 'Four of eight. The other four have started being polite.', 'Half the valley is his. He has begun to get mail.'],
  all: ['Every meadow in the valley is his. The town has called a meeting. The moose is on the ballot. Nobody will say who put him there.'],
  barks: ['Mr. Mayor. Nothing personal.', 'I voted for you!', 'I did NOT vote for you, and I want you to know that.', 'Is this about the parking thing?', 'With respect, Your Honour, hold still.', 'We can talk about this, Mr. Mayor.', 'I have a question about zoning.', 'You said there would be a new library!', 'I would like to report a moose, Mr. Mayor.', 'Are these the office hours?', 'My mother voted for you!', 'Is it true about the salt?', 'Can I have that in writing, Mr. Mayor?', 'I shook your hoof! We talked about potholes!', 'Nobody said anything about a second term!', 'I pay for that road, you know!'],
  issued: 'Issued by the Loon Lake Sheriff, who now reports to him',
  page: (run, day, base) => ({
    ...base, weather: 'Clear, with a mandate', headline: `${run.name} elected mayor`, deck: 'Ran unopposed. Everybody else just ran.',
    lead: [
      `The town of Loon Lake has a new mayor, and he is standing in the road. ${run.name}${run.year > 1 ? `, ${run.year} years old,` : ''} holds all eight territories, ${run.stats.hunters} hunters and the front lawn of Town Hall. He took the oath by looking at it.`,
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
    ad: { title: 'Dale\'s Bait & Tackle', body: 'Official supplier of apologies to the mayor.' },
  }),
};
