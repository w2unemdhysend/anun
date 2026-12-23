import type { WordBook } from './index';

/** English words, chosen for having more than one meaning or many friends. */
export const en: WordBook = {
  packs: {
    classic: `
      Anchor Angel Apple Arch Arrow Badge Bag Ball Band Bank Bar Bark Barrel Basket Bat Beach Bead Beam Bear Bell Belt Bench Berry Bill
      Bird Blade Block Board Boat Bolt Bomb Bond Bone Book Boot Bottle Bow Box Branch Bread Bridge Brush Bubble Bucket Bug Button Cable
      Cage Cake Camp Candle Cap Capital Card Carpet Castle Cat Cell Chain Chair Chalk Change Charge Chest Chip Circle Cliff Cloak Clock
      Cloud Club Coat Code Coin Collar Compass Cone Cook Copper Cork Corner Cotton Court Crane Crown Crystal Cup Current Curtain Cycle
      Deck Desert Diamond Dice Draft Drop Drum Duck Dust Eagle Egg Engine Eye Face Fan Feather Fence Field Figure File Film Fire Fish
      Flag Flash Flute Fly Foot Fork Forest Frame Frost Fuse Garden Gate Gear Ghost Glass Glove Gold Grass Ground Guard Gum Hammer Hand
      Harbor Hat Hawk Heart Hook Horn Horse Ice Iron Island Jam Jar Jet Judge Key King Kite Knife Knight Knot Ladder Lamp Leaf Lemon
      Letter Light Line Lion Lock Log Mail Map Marble Mask Match Medal Mercury Mine Mint Mirror Model Moon Mouse Mouth Nail Needle Nest
      Net Night Note Nut Oil Orange Organ Palm Paper Park Pearl Pen Pepper Pipe Pitch Plane Plant Plate Point Pool Port Post Press Pupil
      Queen Ring River Road Rock Root Rope Rose Ruler Sail Salt Scale School Screen Seal Shadow Shell Shield Ship Shoe Shop Silver Snow
      Soap Spider Spring Square Stage Stamp Star Stick Stone Storm String Sugar Suit Sun Swing Switch Sword Table Tail Tank Tap Teacher
      Thread Throne Ticket Tie Tiger Tooth Torch Tower Track Train Trap Tree Trunk Tube Wall Watch Wave Web Well Whale Wheel Whip Wind
      Window Wing Witch Wolf Wood`,
    scifi: `
      Alien Android Arcade Armor Asteroid Avatar Battery Blaster Boss Cannon Capsule Checkpoint Clone Combo Comet Console Control Cosmos
      Craft Crater Cyborg Drone Dungeon Eclipse Energy Escape Fusion Galaxy Glitch Gravity Guild Hacker Hangar Hologram Hunter Invader
      Joystick Laser Launch Level Loot Magnet Mana Matrix Mech Meteor Mission Module Monster Nebula Neon Nova Orbit Oxygen Patch Pilot
      Pixel Planet Plasma Player Portal Potion Power Probe Program Quest Radar Reactor Rebel Robot Rocket Rover Satellite Saturn Scanner
      Server Shuttle Skill Skin Spawn Sprite Station Stealth Teleport Terminal Titan Turbo Turret Universe Vault Vector Virus Void
      Voyager Warp Wizard Zombie Zone`,
    culture: `
      Actor Album Anthem Artist Audience Award Ballad Ballet Blues Camera Cartoon Casino Chef Chorus Cinema Circus Comedy Comic Concert
      Costume Critic Dance Detective Director Disco Drama Encore Fashion Festival Fiction Gallery Guitar Hero Hit Jazz Jury Karaoke
      Legend Magazine Magic Makeup Melody Microphone Museum Musical Novel Opera Orchestra Painter Palette Paparazzi Parade Party Photo
      Piano Pirate Podcast Poem Poet Portrait Poster Premiere Princess Puppet Radio Rapper Recipe Record Remix Rhythm Rumor Samba Scandal
      Scene Script Sculpture Selfie Sequel Series Show Sitcom Soccer Solo Souvenir Spotlight Stadium Statue Studio Stunt Style Superstar
      Tango Tattoo Theater Trailer Trend Trophy Vampire Villain Vinyl Violin Waltz Western`,
    chaos: `
      Acorn Avalanche Avocado Bagpipe Banana Beard Blanket Blender Boomerang Broccoli Burp Cactus Catapult Cheese Chicken Clown Confetti
      Couch Cucumber Dentist Diaper Dinosaur Donkey Doughnut Dumpling Elbow Elevator Flamingo Fridge Garlic Giraffe Glitter Goblin Gossip
      Grandma Hamster Hiccup Homework Igloo Jelly Kangaroo Ketchup Kettle Laundry Llama Lobster Mammoth Meatball Monday Moose Mop Mosquito
      Mustache Nap Ninja Noodle Octopus Omelet Onion Pajamas Pancake Panic Parrot Penguin Pickle Pigeon Pillow Pizza Popcorn Porcupine
      Potato Prank Pudding Pumpkin Raccoon Sandwich Sausage Slipper Sloth Snail Sneeze Sock Spaghetti Squirrel Tornado Trampoline Tuba
      Turkey Umbrella Unicorn Vacuum Volcano Waffle Walrus Wig Yeti Yogurt Zebra`,
  },
  ideas: [
    ['ocean sea marine nautical sailor', 'Anchor Beach Boat Deck Fish Harbor Island Pearl Port Sail Salt Seal Shell Ship Whale Wave Pirate Lobster Octopus Walrus Net Hook Compass Knot Current Crane Mercury'],
    ['water wet liquid splash swim', 'Bottle Bubble Bucket Cup Current Drop Fish Ice Pipe Pool River Soap Spring Tank Tap Tube Wave Well Whale Kettle Mop Umbrella Laundry'],
    ['royal monarchy majesty reign', 'Castle Court Crown Diamond Gold Guard King Knight Queen Ring Ruler Throne Tower Princess Anthem Rose Legend'],
    ['medieval fortress feudal siege', 'Arch Armor Arrow Bow Castle Catapult Chain Dungeon Flag Gate Horse Knight Shield Sword Throne Torch Tower Cannon Quest'],
    ['weapon fight war attack combat', 'Armor Arrow Blade Bomb Bow Cannon Blaster Knife Laser Mine Shield Sword Tank Turret Whip Hammer Mech Ninja Catapult Boomerang Stealth'],
    ['money cash wealth finance rich', 'Bank Bill Bond Capital Change Charge Coin Copper Gold Silver Shop Vault Casino Diamond Loot Trophy Pearl Mint'],
    ['jewel jewelry gem necklace', 'Bead Chain Crown Crystal Diamond Gold Marble Pearl Ring Silver Watch Glitter Stone'],
    ['metal steel alloy smith', 'Anchor Bell Belt Bolt Chain Coin Copper Gold Hammer Horn Iron Key Mercury Nail Ring Silver Sword Armor Magnet Fork Knife Mine'],
    ['tool repair workshop build carpenter', 'Blade Block Bolt Board Brush Bucket Chain Crane Gear Hammer Hook Ladder Nail Pipe Rope Ruler Screen Switch Wood Knife Needle Craft'],
    ['electric voltage electronics plug', 'Battery Bolt Cable Cell Charge Current Flash Fuse Lamp Light Power Switch Chip Energy Neon Robot Turbo Blender Vacuum Fridge'],
    ['computer digital software internet online', 'Bug Chip Code File Key Mouse Net Screen Web Virus Hacker Server Program Terminal Patch Matrix Pixel Module Console Glitch Mail Hit Post Cloud Table Board'],
    ['videogame gaming gamer esports', 'Zone Teleport Arcade Avatar Boss Checkpoint Combo Console Control Dungeon Glitch Joystick Level Loot Mana Patch Pixel Player Quest Skill Skin Spawn Sprite Server Potion Guild Controller Zombie'],
    ['space astronomy astronaut cosmic', 'Alien Asteroid Capsule Comet Cosmos Crater Eclipse Galaxy Gravity Launch Mercury Meteor Moon Nebula Nova Orbit Planet Probe Rocket Rover Satellite Saturn Shuttle Star Station Sun Universe Void Voyager Titan Oxygen'],
    ['night dark midnight nocturnal', 'Bat Candle Cloak Eclipse Ghost Lamp Moon Night Shadow Star Torch Witch Wolf Vampire Stealth Neon Pajamas Pillow Raccoon Disco'],
    ['bright shine glow illumination', 'Beam Candle Crystal Diamond Fire Flash Lamp Light Mirror Star Sun Torch Laser Neon Spotlight Glitter Nova Plasma Gold'],
    ['hot burning heat flame lava', 'Candle Desert Fire Iron Match Pepper Sun Torch Volcano Reactor Plasma Fuse Kettle Meteor Chalk'],
    ['cold winter freeze arctic chilly', 'Coat Frost Glove Ice Snow Igloo Fridge Penguin Avalanche Yeti Walrus Mammoth Storm Mint Blanket Seal Draft Moose'],
    ['weather forecast climate meteorology', 'Cloud Fan Frost Ice Snow Storm Sun Wind Avalanche Tornado Umbrella Current Bolt Drop Flash Kite'],
    ['animal zoo wildlife beast creature', 'Bat Bear Cat Duck Eagle Hawk Horse Lion Mouse Seal Spider Tiger Whale Wolf Donkey Dinosaur Flamingo Giraffe Hamster Kangaroo Llama Mammoth Moose Octopus Parrot Penguin Porcupine Raccoon Sloth Squirrel Walrus Zebra Cage Crane'],
    ['flying flock birdwatching beak', 'Bird Cage Chicken Crane Duck Eagle Egg Feather Flamingo Fly Hawk Nest Parrot Penguin Pigeon Tail Turkey Wing Bill'],
    ['aviation airport flight airplane', 'Fly Angel Bat Bird Cloud Drone Eagle Hangar Hawk Jet Kite Mosquito Pilot Plane Pigeon Wing Witch Rocket Shuttle Feather Terminal'],
    ['insect creepy pest crawl', 'Bug Fly Mosquito Spider Web Snail Net'],
    ['pet furry fluffy leash', 'Bone Cat Collar Hamster Mouse Parrot Tail Fish Cage Llama Beard Squirrel'],
    ['horror scary spooky haunted', 'Bat Bone Ghost Mask Monster Mouth Shadow Spider Vampire Witch Zombie Clown Panic Night Pumpkin Virus Void Skin Goblin'],
    ['fantasy fairytale myth enchanted wand', 'Castle Cloak Dungeon Ghost Giant Goblin Knight Legend Magic Mana Potion Princess Quest Ring Unicorn Witch Wizard Yeti Titan Portal Crystal Guild Sword'],
    ['tree timber lumber botany', 'Acorn Apple Bark Board Branch Cork Forest Leaf Log Nut Palm Paper Root Stick Trunk Wood Nest Squirrel Orange'],
    ['plant nature flower green bloom', 'Bark Cactus Cotton Forest Garden Grass Leaf Mint Palm Plant Rose Root Spring Tree Berry Fence Field Broccoli'],
    ['fruit juice sweet vitamin', 'Apple Avocado Banana Berry Jam Lemon Orange Pumpkin Mint Jelly Jar Basket'],
    ['vegetable salad vegan healthy', 'Ground Avocado Broccoli Cucumber Garlic Onion Pepper Pickle Potato Pumpkin Root Garden Leaf'],
    ['food meal hungry dinner restaurant', 'Bread Cake Cheese Chicken Dumpling Egg Fish Jam Ketchup Meatball Noodle Omelet Pancake Pizza Potato Sandwich Sausage Spaghetti Turkey Waffle Chef Cook Recipe Plate Fork Table Bill Chip'],
    ['breakfast morning brunch toast', 'Bread Egg Jam Omelet Orange Pancake Sausage Waffle Yogurt Cup Kettle Bacon Butter'],
    ['dessert candy bakery sugary snack', 'Cake Cone Doughnut Gum Jelly Mint Pancake Popcorn Pudding Sugar Waffle Yogurt Chip Berry Cream Cook'],
    ['kitchen utensil cooking tableware', 'Blender Bottle Bucket Cook Cup Fork Fridge Glass Jar Kettle Knife Oil Pepper Plate Recipe Salt Table Chef Blade Tap'],
    ['drink bar cocktail thirsty beer', 'Bar Barrel Bottle Cork Cup Glass Ice Lemon Mint Potion Tap Club Milk Straw Spring'],
    ['clothes clothing wear outfit wardrobe', 'Belt Boot Button Cap Cloak Coat Collar Costume Cotton Glove Hat Mask Pajamas Patch Shoe Slipper Sock Suit Tie Fashion Style Wig Model Laundry'],
    ['sew sewing fabric textile tailor', 'Bead Button Carpet Collar Cotton Curtain Hook Needle Patch Pin Thread Suit Blanket String Pattern Tie Knot'],
    ['feet footwear walking ankle', 'Boot Foot Shoe Slipper Sock Track Road Kangaroo Soccer'],
    ['body anatomy skeleton', 'Bone Cell Chest Elbow Eye Face Foot Hand Heart Mouth Nail Organ Palm Skin Tooth Trunk Pupil Beard Mustache'],
    ['face makeup barber head', 'Beard Eye Mask Mirror Mouth Mustache Tooth Makeup Selfie Portrait Wig Brush Tattoo Cap'],
    ['doctor hospital medicine sick health', 'Bone Capsule Heart Needle Tooth Virus Dentist Mask Sneeze Hiccup Organ Glove Patch Cell Scale Oxygen'],
    ['school classroom student lesson', 'Bell Bench Board Book Chalk Desk Homework Letter Note Pen Paper Pupil Ruler Teacher Test Monday Table Map'],
    ['writing literature author library', 'School Book Letter Line Note Novel Paper Pen Poem Poet Script Fiction Critic Magazine Press Comic Legend Chapter'],
    ['mail envelope delivery courier', 'Box Letter Mail Paper Pigeon Post Stamp Seal Drone Card'],
    ['office paperwork business desk', 'File Letter Note Paper Pen Stamp Tie Suit Boss Monday Chair Table Mail Press Copy'],
    ['art drawing paint museum painting', 'Artist Brush Chalk Comic Frame Gallery Museum Painter Palette Paper Portrait Sculpture Statue Marble Model Pencil Figure'],
    ['music song tune instrument', 'Album Anthem Bagpipe Ballad Band Bell Blues Bow Chorus Concert Disco Drum Flute Guitar Horn Jazz Karaoke Melody Musical Note Opera Orchestra Organ Piano Record Remix Rhythm Rock Solo Tuba Vinyl Violin Rapper Radio Studio String Pitch Triangle Waltz Pipe'],
    ['loud noise sound shout', 'Bell Bomb Burp Drum Horn Jet Rocket Siren Storm Trumpet Whip Karaoke Microphone Concert Tuba Bark Hiccup Sneeze Blender Vacuum'],
    ['ballroom choreography footwork dancer', 'Dance Ball Ballet Club Disco Party Pole Rhythm Samba Stage Swing Tango Tap Waltz Step Costume'],
    ['backstage performance playwright broadway', 'Theater Actor Audience Ballet Costume Critic Curtain Drama Encore Mask Musical Opera Play Premiere Puppet Scene Script Spotlight Stage Ticket Comedy Director Act'],
    ['movie hollywood film oscar', 'Actor Award Camera Cinema Comedy Director Drama Film Popcorn Premiere Scene Screen Script Sequel Star Stunt Superstar Ticket Trailer Villain Western Hero Cast'],
    ['television episode broadcast channel', 'Cartoon Series Show Sitcom Drama Satellite Screen Studio Radio Control Couch Remote Soap Host'],
    ['celebrity famous popular fame', 'Album Award Fashion Hit Magazine Model Paparazzi Podcast Poster Rapper Rumor Scandal Selfie Star Superstar Trend Gossip Legend Tattoo'],
    ['photography picture snapshot lens', 'Album Camera Film Flash Frame Model Paparazzi Photo Portrait Selfie Shadow Studio Glass Poster'],
    ['crime criminal police thief', 'Badge Cell Chain Detective Guard Judge Jury Lock Mask Rope Shadow Court Bond Vault Prison Hacker Trap Loot Pirate Rebel Key'],
    ['law legal lawyer trial', 'Bar Bill Bond Case Court Judge Jury Seal Suit Scale Order Bench'],
    ['security password locked protection', 'Badge Code Fence Gate Guard Key Lock Safe Scanner Shield Vault Camera Wall Cage Hacker'],
    ['sport athlete tournament champion', 'Ball Bat Court Field Glove Goal Medal Net Pitch Pool Ring Soccer Stadium Track Trophy Match Player Trampoline Club Belt Horse'],
    ['win winner victory celebrate', 'Award Crown Cup Flag Gold Medal Trophy Jury Hero Combo Confetti Parade'],
    ['gamble poker bet croupier', 'Casino Ace Card Chip Club Deck Diamond Dice Heart Joker King Queen Suit Table Bank Horse Wheel'],
    ['board chess strategy checkmate', 'Board Block Castle Dice Figure Horse King Knight Queen Square Tower Match'],
    ['party birthday celebration balloon', 'Ball Cake Candle Card Club Confetti Dance Disco Hat Karaoke Music Popcorn Glitter Costume Clown Parade Festival'],
    ['juggling acrobat carnival ringmaster', 'Circus Ball Clown Horse Lion Magic Mask Parade Ring Rope Ticket Tiger Trampoline Whip Cannon Popcorn'],
    ['travel tourist vacation trip journey', 'Bag Beach Boat Bridge Camp Compass Harbor Island Map Palm Park Plane Port Road Souvenir Ticket Train Trunk Voyager Desert Photo'],
    ['car driving vehicle traffic garage', 'Belt Bridge Engine Gear Horn Jam Mirror Oil Park Road Tank Track Trailer Trunk Turbo Wheel Light Cone Van'],
    ['railway rail subway locomotive', 'Bridge Engine Platform Station Ticket Track Train Tube Whistle Steam Bell'],
    ['bicycle riding pedal', 'Bell Chain Cycle Gear Helmet Road Track Wheel Horse'],
    ['house room furniture home cozy', 'Bench Blanket Carpet Chair Chest Couch Curtain Fence Frame Garden Gate Key Lamp Mirror Pillow Table Wall Window Elevator Clock Fridge'],
    ['sleep bedtime dream tired nap', 'Blanket Nap Night Pajamas Pillow Sloth Couch Moon Bear Lamp Slipper'],
    ['clean cleaning tidy hygiene bathroom', 'Brush Bucket Dust Laundry Mop Soap Sponge Vacuum Mirror Bubble Tap Towel Washing Tooth'],
    ['time hour alarm minute', 'Bell Clock Hand Monday Spring Sun Watch Cycle Second'],
    ['round circular sphere', 'Ball Bead Berry Button Circle Coin Cycle Doughnut Egg Eye Marble Moon Orange Pearl Pizza Planet Ring Wheel Plate Meatball Pupil'],
    ['geometry shape math angle', 'Arch Block Circle Cone Corner Cycle Diamond Line Point Ruler Square Vector Figure Compass'],
    ['sharp pointy sting prick', 'Arrow Blade Cactus Fork Hook Knife Nail Needle Pen Porcupine Sword Tooth Pickle Rose Point Glass'],
    ['rope string tie tangled', 'Bow Cable Chain Hook Kite Knot Net Noodle Puppet Spaghetti String Swing Thread Tie Web Whip'],
    ['mountain climbing hiking summit', 'Avalanche Cliff Goat Hook Map Rock Rope Snow Volcano Yeti Boot Camp Stone Eagle'],
    ['stone mineral geology quarry', 'Cliff Crater Crystal Diamond Marble Meteor Mine Rock Salt Statue Wall Pebble Asteroid'],
    ['camping outdoors scout campfire', 'Hunter Ground Bear Camp Compass Fire Forest Kettle Knife Lake Log Map Match Mosquito Tent Torch Stick'],
    ['sahara dry oasis', 'Cactus Camel Desert Dust Palm Sun Mirage Well'],
    ['farm barn cattle harvest', 'Barrel Chicken Cotton Donkey Duck Egg Fence Field Horse Turkey Garden Grass Fork Pumpkin'],
    ['machine futuristic mechanical automation', 'Android Chip Clone Cyborg Drone Engine Gear Mech Module Robot Scanner Terminal Vacuum Rover Titan'],
    ['ufo abduction extraterrestrial flying-saucer', 'Teleport Zone Alien Beam Crater Invader Laser Planet Probe Saucer Portal Universe'],
    ['spy secret undercover espionage', 'Badge Camera Code Detective Disguise Drone Hologram Mission Radar Stealth Shadow Mask Rumor Suit'],
    ['science laboratory experiment physics chemistry', 'Battery Cell Fusion Gravity Laser Magnet Mercury Model Plasma Reactor Scale Tube Virus Vector Oxygen Energy Copper Wave'],
    ['nuclear atomic radiation explosion', 'Bomb Cloud Core Energy Fusion Mine Power Reactor Nova Volcano'],
    ['pirate treasure sailor plunder', 'Anchor Barrel Cannon Chest Coin Flag Gold Hook Island Loot Map Parrot Patch Pearl Ship Sword Cloak'],
    ['cowboy wildwest rodeo saloon', 'Bar Boot Cactus Desert Hat Horse Rope Western Whip Train Star'],
    ['japan samurai sushi tokyo', 'Blade Fan Fish Ninja Sun Karaoke Mech Cartoon Robot'],
    ['italy rome pasta italian', 'Boot Pizza Spaghetti Opera Mask Oil Tower Cheese Fashion'],
    ['egypt pyramid pharaoh', 'Cat Desert Gold Mask River Sun Triangle Eye'],
    ['prehistoric jurassic extinct fossil', 'Bone Dinosaur Egg Mammoth Meteor Fire Stone Mask'],
    ['funny joke humor laugh silly', 'Burp Cartoon Clown Comedy Comic Hiccup Ketchup Mustache Prank Sitcom Wig Banana Puppet Mouth'],
    ['fast speed quick racing', 'Arrow Bolt Flash Horse Jet Laser Rocket Track Turbo Warp Wheel Light Kangaroo Shuttle'],
    ['slow lazy patience', 'Sloth Snail Monday Couch Queue Nap Turtle'],
    ['high tall height altitude', 'Cliff Cloud Crane Elevator Giraffe Kite Ladder Level Plane Tower Tree Eagle'],
    ['jump bounce leap', 'Ball Kangaroo Spring Trampoline Horse Rope Level Player Stunt'],
    ['black goth charcoal', 'Bat Cat Hole Night Oil Pepper Shadow Vinyl Void Witch Zebra Mole'],
    ['white pale snowy', 'Bone Chalk Cloud Cotton Dentist Ghost Paper Pearl Salt Snow Sugar Yogurt Yeti Tooth Igloo'],
    ['yellow banana sunny lemonade', 'Banana Cheese Duck Gold Lemon Sun Submarine Giraffe Sponge'],
    ['striped stripes pattern', 'Zebra Tiger Pajamas Flag Tie Sock Raccoon'],
    ['family relatives grandparents', 'Album Diaper Dinner Grandma Turkey Ring Photo Tree'],
    ['wedding marriage bride', 'Bell Bond Cake Dance Knot Ring Rose Suit Waltz Glass Photo'],
    ['love romance valentine', 'Angel Ballad Card Heart Poem Rose Arrow Ring Match'],
    ['christmas santa holiday reindeer', 'Angel Bell Candle Card Chimney Cookie Moose Snow Sock Star Tree Turkey Orange'],
    ['heaven holy religion church', 'Angel Arch Bell Candle Choir Cloud Cross Harp Organ Wing Gate'],
    ['war army military soldier', 'Badge Base Boot Camp Cap Draft Drum Flag March Mine Parade Radar Tank Medal Cannon Pilot'],
    ['danger warning hazard risk', 'Avalanche Bomb Cliff Crater Escape Fire Mine Panic Shark Storm Tornado Trap Virus Volcano Stunt'],
    ['journalism newspaper news reporter', 'Column Critic Letter Magazine Mail Paper Post Press Rumor Scandal Podcast Radio Gossip Microphone'],
    ['door entrance entry open', 'Bell Frame Gate Key Lock Port Portal Hook Arch Hangar'],
    ['container storage packed', 'Bag Barrel Basket Bottle Box Bucket Capsule Chest Jar Tank Trunk Fridge Vault Module Can'],
    ['smell odor scent stink', 'Cheese Garlic Onion Rose Sock Oil Mint Soap Fish Diaper'],
    ['political government president election', 'Capital Cabinet Flag Party Rebel Scandal Seal Vote Poll Anthem Parade Statue'],
    ['growth evolve baby childhood', 'Diaper Egg Nest Pupil Spring Plant Puppet Cartoon Swing Kite Blanket'],
  ],
};
