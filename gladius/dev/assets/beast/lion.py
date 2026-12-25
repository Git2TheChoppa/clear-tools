# The lion as a sculptor would build him: masses first (trunk, shoulders, haunches, legs, head), then the muscles and tendons on them, then folds and wrinkles.
# Metres; y up, z forward, x to the side; he stands on y = 0 with his weight on all four paws. Only the side x > 0 is described.
import numpy as np
from clay import *

# ---------------------------------------------------------------- the joints (bind pose), and what hangs on what
HEAD_AT, HEAD_PITCH, HEAD_K = np.array([0, 1.045, .690]), np.radians(13), 1.10  # occiput; how far the nose points down; heads in the arena are a little larger than life
_c, _s = np.cos(HEAD_PITCH), np.sin(HEAD_PITCH); HEAD_M = np.array([[1, 0, 0], [0, _c, -_s], [0, _s, _c]])  # head space -> world, columns are the head's own axes
head2world = lambda q: np.asarray(q, float) @ HEAD_M.T * HEAD_K + HEAD_AT
world2head = lambda p: (np.asarray(p, float) - HEAD_AT) @ HEAD_M / HEAD_K
JAW_AT, JAW_OPEN = np.array([0, -.004, .112]), np.radians(20)  # hinge of the jaw in head space, and how far it hangs in the bind pose
SHO, ELB, WRI, KNU, TIP = (.150, .785, .470), (.150, .560, .262), (.138, .205, .318), (.138, .058, .392), (.138, .020, .520)
HIP, KNE, HOC, BAL, TOE = (.105, .885, -.545), (.150, .560, -.395), (.128, .280, -.655), (.128, .055, -.612), (.128, .020, -.500)

# ---------------------------------------------------------------- trunk, neck, legs
def trunk(c):
    R = lambda z, top, bot, w, yc, n=2.2: (0, yc, z, top - yc, yc - bot, w, w, n)
    c.add(Loft([R(-.805, .985, .880, .040, .935), R(-.750, 1.030, .790, .095, .925), R(-.650, 1.066, .705, .138, .915), R(-.520, 1.084, .668, .152, .905), R(-.400, 1.084, .648, .144, .895), R(-.280, 1.076, .622, .147, .880), R(-.140, 1.064, .588, .170, .860), R(0, 1.060, .556, .195, .845), R(.140, 1.068, .532, .210, .840), R(.270, 1.084, .520, .206, .840), R(.400, 1.090, .535, .186, .845), R(.520, 1.092, .600, .160, .870), R(.620, 1.100, .690, .140, .910)], 64, straight=True), 0)
    c.add(Loft([(0, .890, .360, .195, .240, .165, .165), (0, .945, .480, .165, .215, .150, .150), (0, 1.000, .600, .135, .170, .128, .128), (0, 1.040, .720, .115, .130, .112, .112)], 44, straight=True), .06)
def _leg(rows, k): return [(*r[:3], *(q * k for q in r[3:7])) for r in rows]  # the same bones, more meat
def front(c):
    c.add(muscle((.098, 1.095, .235), (.172, .790, .455), .105, .056, (1, .25, 0)), .050)   # shoulder blade and what lies on it
    c.add(muscle((.072, 1.085, .150), (.074, 1.070, .345), .040, .030, (0, 1, 0)), .055)    # its upper rim stands a little above the spine
    c.add(muscle((.142, .985, .165), (.166, .560, .222), .092, .058, (1, .1, 0)), .040)    # triceps, long head
    c.add(muscle((.186, .840, .395), (.184, .570, .255), .060, .040, (1, 0, 0)), .022)      # triceps, outer head
    c.add(muscle((.160, .870, .505), (.154, .585, .325), .070, .060, (1, 0, 0)), .040)      # the upper arm in front (biceps, brachialis)
    c.add(Egg((.110, .770, .500), (.085, .105, .070)), .050)                                # point of the shoulder, breast
    c.add(Egg((0, .640, .420), (.120, .105, .120)), .060); c.add(Egg((0, .800, .520), (.130, .190, .105)), .080)  # breast between the forelegs, and up to the throat
    c.add(Loft(_leg([(.152, .610, .264, .078, .088, .066, .064), (.152, .530, .274, .080, .080, .066, .062), (.150, .450, .290, .072, .068, .060, .055), (.146, .360, .305, .059, .057, .052, .047), (.142, .270, .315, .051, .050, .046, .043), (.140, .205, .320, .053, .053, .050, .047), (.140, .140, .336, .052, .048, .056, .053), (.140, .088, .362, .046, .048, .062, .060)], 1.12), 40, 2.3, (.8, .5)), .048)
    c.add(muscle((.152, .655, .188), (.150, .520, .222), .034, .036), .034)                 # point of the elbow
    c.add(muscle((.192, .560, .300), (.170, .320, .325), .034, .024, (1, 0, .3)), .018)     # extensor of the forearm
    c.add(muscle((.124, .540, .222), (.130, .300, .276), .030, .024, (0, 0, -1)), .020)     # flexors behind
    c.add(Egg((.138, .186, .272), (.016, .020, .014)), .014)                                # pad behind the wrist
    c.add(Egg((.094, .150, .345), (.013, .026, .015)), .012)                                # dew claw
def hind(c):
    c.add(Loft([(.098, .935, -.590, .150, .175, .080, .080), (.115, .840, -.545, .155, .190, .092, .085), (.135, .730, -.490, .130, .170, .090, .072), (.150, .620, -.430, .086, .122, .074, .060), (.150, .560, -.405, .058, .086, .058, .050)], 36, 2.2, (.9, .3)), .085)
    c.add(muscle((.128, .840, -.660), (.148, .440, -.500), .062, .046, (1, 0, -.3)), .060)  # the great muscle at the side runs on over the calf
    c.add(Egg((.088, .985, -.590), (.088, .088, .165)), .060)                               # rump
    c.add(muscle((.085, .930, -.755), (.142, .505, -.480), .075, .052, (1, 0, -.4)), .040)  # hamstrings
    c.add(muscle((.112, 1.010, -.490), (.140, .840, -.620), .085, .050, (1, .5, 0)), .070)  # croup
    c.add(muscle((.120, .905, -.385), (.152, .600, -.375), .070, .052, (1, 0, .3)), .045)   # quadriceps
    c.add(Egg((.152, .572, -.362), (.036, .046, .034)), .025)                               # knee cap
    c.add(Loft(_leg([(.150, .580, -.400, .058, .092, .062, .054), (.146, .485, -.462, .058, .076, .056, .050), (.137, .385, -.548, .043, .050, .043, .040), (.129, .290, -.634, .043, .044, .042, .040), (.127, .240, -.654, .042, .042, .042, .040), (.127, .165, -.649, .040, .039, .042, .040), (.128, .100, -.630, .040, .042, .052, .050)], 1.13), 40, 2.3, (1., .5)), .045)
    c.add(muscle((.152, .580, -.470), (.142, .400, -.560), .036, .034), .025)               # calf
    c.add(Rope([(.140, .440, -.560, .014), (.131, .360, -.632, .0140), (.1275, .312, -.676, .0215)]), .030)  # Achilles tendon to the heel bone
    c.add(muscle((.100, .660, -.250), (.148, .600, -.365), .040, .018, (1, 0, 0)), .050)    # fold of skin from the flank to the knee
TOES = [(-.0500, -.022, .92), (-.0172, .006, 1.), (.0176, .006, 1.), (.0508, -.022, .92)]
def paw(c, x, z, y0, k, fore):  # four toes that rise to a knuckle and run down to the ground on their pads; x, z = middle of the toe joints
    c.add(Egg((x, .062 * k, z - .004), (.062 * k, .046 * k, .070 * k)), .030); c.add(Egg((x, .024 * k, z + .010), (.058 * k, .028 * k, .064 * k)), .016)  # the back of the paw; the great pad below it
    for s in (1, -1): c.add(Egg((x + s * .0500 * k, .0340 * k, z + .0200 * k), (.0120 * k, .0220 * k, .0360 * k)), .014)  # the ball behind the outer toes: no pit where they meet the pad
    for dx, dz, s in TOES: X = x + dx * k; Z = z + dz * k; s = s * k; c.add(Rope([(x + dx * k * .80, .076 * k, Z - .010 * k, .0240 * s), (X, .076 * k, Z + .040 * k, .0252 * s), (X + dx * .05, .056 * k, Z + .076 * k, .0255 * s), (X + dx * .08, .0330 * k, Z + .102 * k, .0235 * s)], 12), .0085); c.add(Egg((X + dx * .05, .0190 * k, Z + .076 * k), (.0205 * s, .0200 * k, .0360 * s)), .012)
def tail(c): c.add(Loft([(0, .965, -.760, .050, .050, .042, .042), (0, .905, -.862, .036, .036, .032, .032), (0, .780, -.950, .029, .029, .026, .026), (0, .620, -1.005, .0245, .0245, .0235, .0235), (0, .450, -1.030, .021, .021, .021, .021), (0, .280, -1.020, .019, .019, .019, .019), (0, .180, -1.000, .015, .015, .015, .015)], 40, 2.), .045)
def relief(c):  # what a lean animal shows under short fur: the borders of the muscles, the hollows, a few ribs
    L = lambda rows, m=10: c.carve(Line(rows, m)); D = lambda at, r, h: c.carve(Dab(at, r, h))
    L([(.150, 1.030, .120, .030, .004), (.195, .900, .110, .032, .012), (.205, .760, .125, .032, .013), (.195, .620, .165, .026, .008)])      # behind the shoulder
    L([(.165, 1.000, .250, .018, .003), (.215, .880, .300, .020, .010), (.232, .760, .310, .018, .011), (.222, .640, .285, .015, .005)])      # between the two heads of the triceps
    L([(.205, .620, .262, .013, .002), (.218, .520, .286, .013, .007), (.200, .400, .305, .012, .007), (.184, .290, .318, .010, .002)])        # the forearm: stretchers before, benders behind
    L([(.200, .560, .350, .012, .002), (.200, .460, .350, .012, .006), (.184, .340, .350, .010, .003)])
    L([(.130, 1.035, -.560, .026, .003), (.190, .860, -.560, .028, .009), (.212, .720, -.500, .024, .010), (.200, .600, -.440, .018, .004)])   # thigh: the front of it, the great muscle at the side ...
    L([(.120, .960, -.720, .024, .003), (.168, .800, -.660, .024, .008), (.180, .660, -.580, .020, .009), (.170, .540, -.510, .016, .004)])   # ... and the hamstrings
    D((.166, .400, -.605), (.018, .070, .024), -.013); D((.098, .400, -.605), (.018, .070, .024), -.011)                                   # the hollows on both sides of the great tendon
    D((.150, .900, -.345), (.050, .085, .062), -.014); D((.110, 1.062, -.440), (.030, .024, .040), .011)                                   # flank; point of the hip
    for i in range(6): z = .060 - i * .058; L([(.150, .960, z, .012, .0005), (.195, .850, z - .020, .013, .0034), (.200, .740, z - .010, .013, .0034), (.170, .640, z + .030, .012, .0005)], 8)  # ribs
    L([(.022, 1.060, .080, .013, .002), (.022, 1.050, -.150, .013, .004), (.024, 1.075, -.450, .013, .003)], 8)                              # beside the spine
def body():
    c = Clay(.006); trunk(c); front(c); hind(c); relief(c); paw(c, .140, .386, 0, 1.18, True); paw(c, .128, -.604, 0, 1.04, False); tail(c); c.cut(Fn(lambda x, y, z: y + F(0), (-1, -1, -2), (1, .004, 2)), .004)  # flat below: he has weight
    return c

# ---------------------------------------------------------------- the head, in its own space: the occiput is the origin, the row of teeth runs along z, the nose is at z = .40
EYE, ER = np.array([.0590, .0610, .2360]), .0200
EZ = nrm([.40, .07, .91]); EX = nrm(np.cross([-.24, .95, .06], EZ)); EY = np.cross(EZ, EX)  # the way it looks; along the lids, towards the outer corner (which stands higher); across them
LID_UP, LID_LO = .0088, .0088  # how far the lids stand open, from the line between the corners
def _frame(q): return (q[0] - EYE[0], q[1] - EYE[1], q[2] - EYE[2])
def skull(c):
    R = lambda z, top, bot, w, yc, n=2.2: (0, yc, z, top - yc, yc - bot, w, w, n)
    c.add(Loft([R(-.030, .080, -.050, .076, .015), R(.020, .106, -.060, .100, .022), R(.080, .121, -.060, .116, .026), R(.140, .123, -.050, .118, .030), R(.190, .116, -.036, .108, .034), R(.232, .104, -.028, .086, .032), R(.275, .090, -.026, .070, .024), R(.315, .078, -.026, .064, .018), R(.355, .067, -.026, .060, .012), R(.386, .054, -.022, .048, .008)], 40, 2.6, (.5, .30)), 0)
    c.add(Loft([(0, .074, .200, .037, .030, .050, .050, 3.2), (0, .068, .245, .034, .030, .0425, .0425, 4.), (0, .056, .300, .031, .030, .0390, .0390, 4.4), (0, .043, .350, .028, .028, .0390, .0390, 4.4), (0, .031, .384, .025, .022, .0385, .0385, 4.)], 24, 3., (.5, .20)), .007)  # the broad flat bridge of the nose
    c.add(Rope([(.026, .0830, .2690, .0100), (.044, .0915, .2540, .0125), (.066, .0965, .2290, .0140), (.088, .0900, .1940, .0140), (.102, .0740, .1620, .0130)], 14), .024)  # brow: low at the nose, that is what makes him look stern
    c.add(Egg((.092, .024, .202), (.027, .028, .058)), .030)   # cheek bone
    c.add(Egg((.074, -.004, .236), (.024, .036, .060)), .030)  # and the flesh under it: no pit behind the whiskers
    c.add(Egg((.090, -.026, .130), (.036, .064, .066)), .036)  # the muscle that closes the jaw
    c.add(Egg((.0430, -.011, .344), (.0375, .039, .053)), .014)  # the pads of the whiskers
    c.add(Egg((.0300, -.013, .3785), (.0290, .0315, .0225)), .010)
    c.add(muscle((.066, -.018, .205), (.056, -.018, .360), .036, .017, (1, 0, 0), 1.1), .016)  # the wall of the mouth behind them
    c.add(Rope([(0, -.027, .3905, .0085), (.015, -.036, .3910, .0105), (.041, -.051, .3740, .0135), (.062, -.0590, .3330, .0140), (.0740, -.0605, .2880, .0140), (.0815, -.0580, .2440, .0130), (.0870, -.0490, .2060, .0110)], 16), .014)  # the lip that hangs over the teeth
def palate(c): c.cut(PALATE, .006)
def eyes(c):
    c.cut(Egg(EYE + EZ * .023, (.027, .0150, .012), np.stack([EX, EY, EZ])), .012)    # the socket
    c.add(Egg(EYE, (ER + .0040, ER + .0034, ER + .0030), np.stack([EX, EY, EZ])), .006)  # lids over the eyeball
    lid = lambda x, y, z: (lambda ex, ey, ez: np.maximum(np.maximum(ey - LID_UP * np.clip(1 - ((ex + .004) / .0235) ** 2, 0, 1) ** .60, -ey - LID_LO * np.clip(1 - ((ex - .002) / .0225) ** 2, 0, 1) ** .75) * .9, -ez))(*[(x - EYE[0]) * F(A[0]) + (y - EYE[1]) * F(A[1]) + (z - EYE[2]) * F(A[2]) for A in (EX, EY, EZ)])
    c.cut(Fn(lid, EYE - .026, EYE + .032), .0018)
    c.carve(Line([(.0400, .0520, .2560, .0038, .0026), (.0370, .0430, .2680, .0042, .0034), (.0375, .0300, .2800, .0048, .0018)], 6))  # the furrow that runs from the inner corner down beside the nose
_N = Loft([(0, .0530, .3930, .0060, .012, .0325, .0325, 3.2), (0, .0440, .3985, .0075, .014, .0385, .0385, 3.2), (0, .0310, .4005, .0080, .014, .0355, .0355, 2.8), (0, .0165, .3995, .0070, .012, .0195, .0195, 2.4), (0, .0030, .3965, .0050, .010, .0085, .0085, 2.)], 20, 2.4, (.35, .5))
def leather(q, d): return ss(.0068, .0032, d) * ss(.3820, .3890, q[..., 2])  # what of it is bare: the face of it and the wings beside it, not the top
def nose(c):
    c.carve(Line([(0, .128, .100, .016, .0015), (0, .122, .160, .016, .0045), (0, .110, .215, .014, .0040), (0, .100, .255, .012, .0010)], 10))  # the soft furrow between the brows
    c.add(_N, .005)
    c.cut(Rope([(.0140, .0230, .4125, .0036), (.0195, .0240, .4085, .0062), (.0260, .0262, .4015, .0060)], 8), .0025); c.carve(Line([(.0285, .0252, .4030, .0026, .0060), (.0345, .0272, .3955, .0024, .0060), (.0390, .0335, .3860, .0022, .0030)], 8))  # nostrils like commas
    c.carve(Line([(0, .0190, .4075, .0020, .0040), (0, .0020, .4020, .0024, .0060), (0, -.014, .3990, .0030, .0080), (0, -.030, .3985, .0034, .0090)], 8))  # the cleft down to the lip
    c.carve(Line([(.0180, .0105, .4020, .0022, .0030), (.0300, .0160, .3965, .0024, .0040), (.0405, .0280, .3875, .0028, .0040), (.0415, .0420, .3800, .0030, .0015)], 8))  # where the leather ends
def ears(c):
    U = nrm([.62, .77, -.16]); D = nrm(np.array([.50, .0, .86]) - U * (np.array([.50, .0, .86]) @ U)); R = np.stack([np.cross(U, D), U, D]); O = np.array([.112, .118, .046])
    c.add(Egg(O, (.0435, .0465, .024), R), .020); c.cut(Egg(O + D * .018 + U * .004, (.0325, .0360, .0255), R), .006)
    c.add(Rope([(.080, .102, .070, .012), (.092, .102, .072, .008)]), .012)
HOLLOW = Loft([(0, -.044, .150, .030, .024, .040, .040), (0, -.040, .230, .030, .022, .040, .040), (0, -.038, .300, .030, .020, .033, .033), (0, -.036, .346, .030, .016, .021, .021)], 16, 2.6, (.6, .4))
PALATE = Loft([(0, -.050, .150, .030, .040, .044, .044), (0, -.050, .210, .034, .040, .049, .049), (0, -.050, .280, .036, .040, .050, .050), (0, -.050, .345, .032, .040, .037, .037), (0, -.050, .366, .020, .040, .022, .022)], 20, 2.6, (.6, .5))
def jaw_():  # the lower jaw, drawn closed
    c = Clay(.004); c.add(Loft([(.080, -.036, .108, .036, .044, .018, .020), (.071, -.056, .170, .024, .034, .016, .020), (.056, -.064, .235, .019, .031, .015, .022), (.039, -.067, .300, .018, .031, .015, .024), (.023, -.067, .343, .020, .032, .019, .024)], 24, 2.4, (.6, .7)), 0)
    c.add(Egg((0, -.074, .361), (.0385, .0385, .0320)), .018); c.add(Egg((0, -.084, .230), (.052, .018, .110)), .024)     # chin; the floor of the mouth
    c.add(Rope([(0, -.045, .3840, .0090), (.013, -.044, .3810, .0088), (.030, -.043, .3610, .0088), (.045, -.044, .312, .0085), (.059, -.043, .262, .0085)], 12), .010)  # lower lip
    c.cut(HOLLOW, .006)
    c.add(TONGUE, .004); return c
def turn(a): return np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
TONGUE = Loft([(0, -.066, .150, .018, .018, .036, .036), (0, -.054, .230, .015, .016, .036, .036), (0, -.049, .300, .010, .014, .031, .031), (0, -.046, .338, .006, .010, .022, .022)], 16, 2.4, (.5, .6))
JAW_M = turn(JAW_OPEN); jaw2head = lambda q: (np.asarray(q, float) - JAW_AT) @ JAW_M.T + JAW_AT
def head(jaw=True, open_=None):
    M = JAW_M if open_ is None else turn(open_); J = lambda q: (np.asarray(q, float) - JAW_AT) @ M.T + JAW_AT; at = JAW_AT - M @ JAW_AT; c = Clay(.003); skull(c); palate(c)
    if jaw: c.body(jaw_(), .012, at, M)
    a, b = np.array([.077, -.040, .240]), J([.072, -.046, .240]); m = (a + b) / 2 + [.0, 0, -.018]  # the corner of the mouth, and the cheek behind it
    c.add(Rope([(*a, .013), (*(m + [0, .010, 0]), .013), (*(m - [0, .010, 0]), .013), (*b, .013)], 8), .014)
    c.add(muscle(a + [.004, .012, -.055], b + [.004, -.012, -.055], .052, .020, (1, 0, 0), 1.4), .024)
    eyes(c); nose(c); ears(c); return c
def whole(jaw=True):  # everything but mane and teeth, in the world
    c = body(); c.body(head(), .05, HEAD_AT, HEAD_M, HEAD_K); return c
