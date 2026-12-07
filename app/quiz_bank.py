"""Topic-tagged mock quiz bank, AI quiz generator, and custom quiz parser."""

import random
import re
from typing import Dict, List, Optional

# Curated topic-tagged question bank organized by lowercase keyword matching
QUESTION_BANK: Dict[str, List[dict]] = {
    "atomic structure": [
        {
            "difficulty": "Easy",
            "q": "Which quantum number determines the shape of an atomic orbital?",
            "options": [
                "Principal quantum number (n)",
                "Azimuthal quantum number (l)",
                "Magnetic quantum number (m_l)",
                "Spin quantum number (m_s)",
            ],
            "ans": 1,
            "exp": "The azimuthal (angular momentum) quantum number l defines orbital shape (s, p, d, f).",
        },
        {
            "difficulty": "Easy",
            "q": "What is the maximum number of electrons that can occupy a single p-subshell?",
            "options": ["2", "6", "10", "14"],
            "ans": 1,
            "exp": "A p-subshell has 3 orbitals, each holding up to 2 electrons (3 × 2 = 6).",
        },
        {
            "difficulty": "Medium",
            "q": "According to Hund's rule of maximum multiplicity, electrons entering degenerate orbitals:",
            "options": [
                "Pair up immediately in the lowest energy orbital",
                "Occupy orbitals singly with parallel spins before pairing",
                "Alternate spins in the same orbital",
                "Fill higher n shells before lower l subshells",
            ],
            "ans": 1,
            "exp": "Hund's rule minimizes electron-electron repulsion by placing one electron with parallel spin in each degenerate orbital first.",
        },
        {
            "difficulty": "Medium",
            "q": "Which electron configuration represents a ground-state Chromium (Z = 24) atom?",
            "options": ["[Ar] 3d^4 4s^2", "[Ar] 3d^5 4s^1", "[Ar] 3d^6", "[Ar] 3d^3 4s^2 4p^1"],
            "ans": 1,
            "exp": "Half-filled 3d^5 stability causes Chromium to adopt [Ar] 3d^5 4s^1.",
        },
        {
            "difficulty": "Hard",
            "q": "For a hydrogen atom, what is the total number of radial nodes in a 4p orbital?",
            "options": ["1", "2", "3", "4"],
            "ans": 1,
            "exp": "Number of radial nodes = n - l - 1 = 4 - 1 - 1 = 2.",
        },
    ],
    "chemical bonding": [
        {
            "difficulty": "Easy",
            "q": "What is the molecular geometry of CH4 (methane) according to VSEPR theory?",
            "options": ["Trigonal planar", "Tetrahedral", "Trigonal pyramidal", "Square planar"],
            "ans": 1,
            "exp": "Carbon has 4 bonding pairs and 0 lone pairs in CH4, giving a tetrahedral geometry (109.5 deg).",
        },
        {
            "difficulty": "Easy",
            "q": "Which type of bond involves the complete transfer of electrons from a metal to a nonmetal?",
            "options": ["Covalent bond", "Ionic bond", "Hydrogen bond", "Coordinate bond"],
            "ans": 1,
            "exp": "Ionic bonding occurs via electrostatic attraction after electron transfer from metal to nonmetal.",
        },
        {
            "difficulty": "Medium",
            "q": "What is the hybridization of the central atom in SF6?",
            "options": ["sp3", "sp3d", "sp3d2", "sp2"],
            "ans": 2,
            "exp": "Sulfur forms 6 sigma bonds with 0 lone pairs in SF6, requiring sp3d2 hybridization (octahedral).",
        },
        {
            "difficulty": "Medium",
            "q": "Why is the H-O-H bond angle in water (104.5 deg) smaller than the ideal tetrahedral angle (109.5 deg)?",
            "options": [
                "Oxygen has sp2 hybridization",
                "Lone pair-bonding pair repulsion is greater than bonding pair-bonding pair repulsion",
                "Hydrogen atoms repel each other strongly",
                "Water forms ionic resonance structures",
            ],
            "ans": 1,
            "exp": "The two lone pairs on oxygen exert stronger repulsion, compressing the H-O-H bond angle to 104.5 deg.",
        },
        {
            "difficulty": "Medium",
            "q": "According to Molecular Orbital Theory, what is the bond order of O2?",
            "options": ["1", "1.5", "2", "2.5"],
            "ans": 2,
            "exp": "O2 has 10 bonding electrons and 6 antibonding electrons: (10 - 6) / 2 = 2.",
        },
        {
            "difficulty": "Hard",
            "q": "Which molecule has a net dipole moment equal to zero despite having polar bonds?",
            "options": ["NH3", "H2O", "CO2", "SO2"],
            "ans": 2,
            "exp": "CO2 is linear and symmetrical, so the two opposing C=O bond dipoles cancel completely.",
        },
    ],
    "thermodynamics": [
        {
            "difficulty": "Easy",
            "q": "Which equation defines Gibbs free energy change at constant temperature and pressure?",
            "options": ["Delta G = Delta H + T Delta S", "Delta G = Delta H - T Delta S", "Delta G = T Delta S - Delta H", "Delta G = Delta U + P Delta V"],
            "ans": 1,
            "exp": "Gibbs free energy is defined by Delta G = Delta H - T Delta S; negative Delta G indicates spontaneity.",
        },
        {
            "difficulty": "Easy",
            "q": "An exothermic reaction is one in which:",
            "options": [
                "Heat is absorbed from the surroundings (Delta H > 0)",
                "Heat is released to the surroundings (Delta H < 0)",
                "Entropy always decreases",
                "Temperature drops to zero",
            ],
            "ans": 1,
            "exp": "Exothermic processes release thermal energy to the surroundings, giving negative Delta H.",
        },
        {
            "difficulty": "Medium",
            "q": "When is a reaction spontaneous at ALL temperatures?",
            "options": [
                "Delta H > 0 and Delta S < 0",
                "Delta H < 0 and Delta S > 0",
                "Delta H > 0 and Delta S > 0",
                "Delta H < 0 and Delta S < 0",
            ],
            "ans": 1,
            "exp": "When Delta H < 0 and Delta S > 0, both terms make Delta G = Delta H - T Delta S negative at any temperature T > 0.",
        },
        {
            "difficulty": "Medium",
            "q": "According to Hess's Law, the total enthalpy change of a reaction:",
            "options": [
                "Depends on the reaction pathway and catalysts",
                "Is independent of the pathway between initial and final states",
                "Equals zero for all reversible reactions",
                "Increases exponentially with pressure",
            ],
            "ans": 1,
            "exp": "Enthalpy is a state function, so Delta H depends only on initial and final states.",
        },
        {
            "difficulty": "Hard",
            "q": "For an isothermal reversible expansion of 1 mol of an ideal gas from V1 to V2, work done by the gas is:",
            "options": ["P(V2 - V1)", "nRT ln(V2 / V1)", "0", "Cv (T2 - T1)"],
            "ans": 1,
            "exp": "Integrating P dV = (nRT/V) dV from V1 to V2 yields W = nRT ln(V2/V1).",
        },
    ],
    "organic chemistry": [
        {
            "difficulty": "Easy",
            "q": "Which functional group characterizes a carboxylic acid?",
            "options": ["-OH", "-CHO", "-COOH", "-COOR"],
            "ans": 2,
            "exp": "Carboxylic acids contain the carboxyl group (-COOH).",
        },
        {
            "difficulty": "Medium",
            "q": "An SN2 nucleophilic substitution reaction proceeds with:",
            "options": [
                "Racemization via a carbocation intermediate",
                "Inversion of configuration in a single concerted step",
                "Retention of configuration only",
                "First-order kinetics depending only on substrate",
            ],
            "ans": 1,
            "exp": "SN2 uses backside attack in one concerted bimolecular step, causing Walden inversion.",
        },
        {
            "difficulty": "Medium",
            "q": "Which rule predicts the major product in the addition of HX to an unsymmetrical alkene?",
            "options": ["Huckel's rule", "Markovnikov's rule", "Zaitsev's rule", "Bredt's rule"],
            "ans": 1,
            "exp": "Markovnikov's rule states the proton adds to the carbon with more hydrogens to form the more stable carbocation.",
        },
        {
            "difficulty": "Hard",
            "q": "How many pi electrons are required for a planar, cyclic, conjugated system to be aromatic by Huckel's rule?",
            "options": ["4n", "4n + 2", "2n + 1", "6n"],
            "ans": 1,
            "exp": "Huckel's rule requires (4n + 2) pi electrons (e.g., 2, 6, 10) for aromaticity.",
        },
    ],
    "trigonometry": [
        {
            "difficulty": "Easy",
            "q": "What is the exact value of sin^2(x) + cos^2(x) for any real number x?",
            "options": ["0", "1", "tan(x)", "2"],
            "ans": 1,
            "exp": "The fundamental Pythagorean identity is sin^2(x) + cos^2(x) = 1.",
        },
        {
            "difficulty": "Medium",
            "q": "What is sin(2x) equal to?",
            "options": ["2 sin(x)", "2 sin(x) cos(x)", "cos^2(x) - sin^2(x)", "sin(x) + cos(x)"],
            "ans": 1,
            "exp": "Using the angle-addition identity sin(x + x) = 2 sin(x) cos(x).",
        },
        {
            "difficulty": "Medium",
            "q": "What is the period of the function f(x) = cos(3x)?",
            "options": ["2 pi", "2 pi / 3", "3 pi", "pi / 3"],
            "ans": 1,
            "exp": "The period of cos(kx) is 2 pi / |k|, so for k = 3 the period is 2 pi / 3.",
        },
    ],
    "differential calculus": [
        {
            "difficulty": "Easy",
            "q": "What is the derivative of f(x) = x^4 with respect to x?",
            "options": ["x^3", "4x^3", "4x^4", "x^5 / 5"],
            "ans": 1,
            "exp": "By the power rule, d/dx(x^n) = n x^(n-1), giving 4x^3.",
        },
        {
            "difficulty": "Medium",
            "q": "What is d/dx [sin(2x)]?",
            "options": ["cos(2x)", "2 cos(2x)", "-2 cos(2x)", "2 sin(2x)"],
            "ans": 1,
            "exp": "Applying the chain rule gives cos(2x) * 2 = 2 cos(2x).",
        },
        {
            "difficulty": "Hard",
            "q": "At an inflection point of a twice-differentiable function f(x), what always happens?",
            "options": [
                "f'(x) must equal zero",
                "The concavity of f(x) changes sign",
                "f(x) reaches an absolute maximum",
                "f''(x) is always positive",
            ],
            "ans": 1,
            "exp": "An inflection point is defined by a change in the sign of the second derivative (concavity).",
        },
    ],
    "linear algebra": [
        {
            "difficulty": "Easy",
            "q": "A square matrix A is invertible if and only if:",
            "options": ["det(A) = 0", "det(A) != 0", "All entries are positive", "A is symmetric"],
            "ans": 1,
            "exp": "A square matrix has an inverse precisely when its determinant is non-zero.",
        },
        {
            "difficulty": "Medium",
            "q": "The trace of a square matrix equals:",
            "options": [
                "The product of its eigenvalues",
                "The sum of its main diagonal entries (and sum of eigenvalues)",
                "Its determinant",
                "The rank of the matrix",
            ],
            "ans": 1,
            "exp": "Trace is the sum of main diagonal entries, which also equals the sum of eigenvalues.",
        },
    ],
    "probability": [
        {
            "difficulty": "Easy",
            "q": "If two events A and B are independent, then P(A and B) equals:",
            "options": ["P(A) + P(B)", "P(A) * P(B)", "P(A) / P(B)", "P(A) - P(B)"],
            "ans": 1,
            "exp": "Independence means P(A intersect B) = P(A) * P(B).",
        },
        {
            "difficulty": "Medium",
            "q": "Bayes' theorem is primarily used to compute:",
            "options": [
                "The mean of a normal distribution",
                "Posterior conditional probability P(A|B) from P(B|A)",
                "The variance of independent random variables",
                "Combinatorial permutations",
            ],
            "ans": 1,
            "exp": "Bayes' theorem updates prior probability P(A) with likelihood P(B|A) to find P(A|B).",
        },
    ],
    "mechanics": [
        {
            "difficulty": "Easy",
            "q": "What is the SI unit of work and energy?",
            "options": ["Newton", "Watt", "Joule", "Pascal"],
            "ans": 2,
            "exp": "Work = Force × Displacement = N·m = Joule (J).",
        },
        {
            "difficulty": "Medium",
            "q": "In an elastic collision between two isolated bodies, which quantities are conserved?",
            "options": [
                "Momentum only",
                "Kinetic energy only",
                "Both total linear momentum and total kinetic energy",
                "Neither momentum nor kinetic energy",
            ],
            "ans": 2,
            "exp": "Elastic collisions conserve both linear momentum and total kinetic energy.",
        },
        {
            "difficulty": "Hard",
            "q": "What is the moment of inertia of a solid uniform sphere of mass M and radius R about its diameter?",
            "options": ["(1/2) MR^2", "(2/5) MR^2", "(2/3) MR^2", "MR^2"],
            "ans": 1,
            "exp": "For a solid sphere about a central axis, I = (2/5) M R^2.",
        },
    ],
    "electromagnetism": [
        {
            "difficulty": "Easy",
            "q": "According to Ohm's Law, for an ohmic conductor at constant temperature:",
            "options": ["V = I / R", "V = I * R", "I = V * R", "R = V * I"],
            "ans": 1,
            "exp": "Ohm's Law relates voltage, current, and resistance via V = I * R.",
        },
        {
            "difficulty": "Medium",
            "q": "Faraday's Law of electromagnetic induction states that the induced EMF is proportional to:",
            "options": [
                "The total magnetic flux",
                "The negative rate of change of magnetic flux",
                "The resistance of the coil",
                "The electric charge stored",
            ],
            "ans": 1,
            "exp": "EMF = -d(Phi_B)/dt; changing magnetic flux induces an electromotive force.",
        },
    ],
    "optics": [
        {
            "difficulty": "Medium",
            "q": "Total internal reflection can occur only when light travels from:",
            "options": [
                "A lower refractive index medium to a higher refractive index medium",
                "A higher refractive index medium to a lower refractive index medium above the critical angle",
                "Air into glass at normal incidence",
                "Vacuum into water",
            ],
            "ans": 1,
            "exp": "Total internal reflection requires n1 > n2 and angle of incidence > critical angle.",
        },
    ],
    "quantum basics": [
        {
            "difficulty": "Medium",
            "q": "What is the de Broglie wavelength of a particle with momentum p?",
            "options": ["h * p", "h / p", "p / h", "h * c / p"],
            "ans": 1,
            "exp": "De Broglie's relation gives lambda = h / p.",
        },
    ],
    "cell biology": [
        {
            "difficulty": "Easy",
            "q": "Which organelle is the primary site of ATP synthesis via oxidative phosphorylation?",
            "options": ["Golgi apparatus", "Mitochondrion", "Lysosome", "Ribosome"],
            "ans": 1,
            "exp": "Mitochondria generate most cellular ATP through the electron transport chain and ATP synthase.",
        },
        {
            "difficulty": "Medium",
            "q": "During which phase of the cell cycle does DNA replication occur?",
            "options": ["G1 phase", "S phase", "G2 phase", "M phase"],
            "ans": 1,
            "exp": "S (synthesis) phase replicates the cell's genomic DNA before mitosis.",
        },
    ],
    "genetics": [
        {
            "difficulty": "Medium",
            "q": "In a Mendelian monohybrid cross between two heterozygotes (Aa x Aa), what is the expected phenotypic ratio for complete dominance?",
            "options": ["1:1", "3:1", "1:2:1", "9:3:3:1"],
            "ans": 1,
            "exp": "Genotypes AA, Aa, Aa show the dominant phenotype (3) and aa shows recessive (1).",
        },
    ],
    "data structures": [
        {
            "difficulty": "Easy",
            "q": "What is the average time complexity for looking up a key in a well-sized hash table?",
            "options": ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
            "ans": 0,
            "exp": "Hash tables achieve O(1) expected lookup time using hash indexing.",
        },
        {
            "difficulty": "Medium",
            "q": "Which traversal of a Binary Search Tree yields elements in sorted ascending order?",
            "options": ["Pre-order", "In-order", "Post-order", "Level-order"],
            "ans": 1,
            "exp": "In-order traversal visits Left -> Root -> Right, producing sorted values in a BST.",
        },
    ],
    "algorithms": [
        {
            "difficulty": "Medium",
            "q": "What is the worst-case time complexity of Merge Sort on an array of n elements?",
            "options": ["O(n)", "O(n log n)", "O(n^2)", "O(log n)"],
            "ans": 1,
            "exp": "Merge Sort consistently divides the array in half and merges in linear time: O(n log n).",
        },
        {
            "difficulty": "Medium",
            "q": "Which algorithm finds shortest paths from a single source in a graph with non-negative edge weights?",
            "options": ["Kruskal's algorithm", "Dijkstra's algorithm", "Prim's algorithm", "DFS"],
            "ans": 1,
            "exp": "Dijkstra's greedy relaxation finds shortest paths when all edge weights are >= 0.",
        },
    ],
}


def _synthesize_topic_question(course_name: str, topic_name: str, difficulty: str, variant_idx: int) -> dict:
    """Generate a structured, topic-tagged practice question when bank items are exhausted."""
    templates = [
        (
            f"[{difficulty}] In {course_name} ({topic_name}), which strategy best strengthens conceptual mastery during problem solving (Practice Item #{variant_idx})?",
            [
                f"Derive the core principle of {topic_name} from first principles and verify boundary conditions",
                f"Skip conceptual definitions in {topic_name} and memorize isolated numbers only",
                "Ignore units and assumptions when solving multi-step problems",
                "Avoid checking edge cases after computing an answer",
            ],
            0,
            f"Deriving principles and checking edge cases builds lasting mastery in {topic_name}.",
        ),
        (
            f"[{difficulty}] Which statement accurately reflects a key diagnostic check when reviewing {topic_name} in {course_name} (Drill #{variant_idx})?",
            [
                "Every formula applies identically without checking system constraints",
                f"Connecting {topic_name} definitions, governing relationships, and worked examples reduces conceptual errors",
                f"{topic_name} has no connection to other topics in {course_name}",
                "Guessing intermediate steps improves accuracy on timed exams",
            ],
            1,
            f"Linking definitions, equations, and worked examples is essential for mastering {topic_name}.",
        ),
        (
            f"[{difficulty}] When preparing for an exam question on {topic_name} ({course_name}), what is the most reliable verification step (Check #{variant_idx})?",
            [
                "Round every intermediate quantity to one significant digit",
                "Ignore the direction/sign conventions of the problem",
                f"Test your solution against known limiting cases and fundamental rules of {topic_name}",
                "Stop reviewing as soon as a single example works",
            ],
            2,
            f"Testing limiting cases and fundamental rules catches common mistakes in {topic_name}.",
        ),
        (
            f"[{difficulty}] A common mistake students make in {topic_name} ({course_name}) is (Focus #{variant_idx}):",
            [
                "Checking dimensional or logical consistency",
                "Writing down given values and assumptions clearly",
                "Applying a formula outside its valid conditions without verifying prerequisites",
                "Breaking complex problems into smaller sub-steps",
            ],
            2,
            f"Always verify prerequisites before applying a rule or equation in {topic_name}.",
        ),
    ]
    q_text, opts, ans_idx, exp = templates[(variant_idx - 1) % len(templates)]
    return {"q": q_text, "options": opts, "ans": ans_idx, "exp": exp}


def generate_ai_quiz_questions(
    course_name: str,
    topics: List[dict],
    difficulty: str = "Medium",
    num_questions: int = 10,
) -> List[dict]:
    """Build a balanced list of topic-tagged quiz questions across selected topics."""
    if not topics:
        return []
    num_questions = max(1, min(40, int(num_questions)))
    rng = random.Random()

    # Collect matching bank questions per topic
    per_topic_pool: Dict[int, List[dict]] = {}
    for t in topics:
        t_key = t["name"].strip().lower()
        matched = []
        for bank_key, items in QUESTION_BANK.items():
            if bank_key == t_key or bank_key in t_key or t_key in bank_key:
                matched.extend(items)
        # Prioritize matching difficulty while keeping others as fallback
        diff_match = [m for m in matched if m.get("difficulty", "Medium").lower() == difficulty.lower()]
        others = [m for m in matched if m not in diff_match]
        rng.shuffle(diff_match)
        rng.shuffle(others)
        per_topic_pool[t["id"]] = diff_match + others

    questions: List[dict] = []
    topic_cycle_idx = 0
    synth_counter: Dict[int, int] = {t["id"]: 0 for t in topics}

    for idx in range(num_questions):
        topic = topics[topic_cycle_idx % len(topics)]
        topic_cycle_idx += 1
        tid = topic["id"]
        pool = per_topic_pool[tid]
        if pool:
            item = pool.pop(0)
            q_data = {
                "topic_id": tid,
                "topic_name": topic["name"],
                "question_text": item["q"],
                "options": list(item["options"]),
                "correct_index": item["ans"],
                "explanation": item["exp"],
            }
        else:
            synth_counter[tid] += 1
            synth = _synthesize_topic_question(course_name, topic["name"], difficulty, synth_counter[tid])
            q_data = {
                "topic_id": tid,
                "topic_name": topic["name"],
                "question_text": synth["q"],
                "options": synth["options"],
                "correct_index": synth["ans"],
                "explanation": synth["exp"],
            }
        questions.append(q_data)

    return questions


def parse_custom_quiz_text(raw_text: str, topics: List[dict], default_topic_id: Optional[int] = None) -> List[dict]:
    """Parse student-provided quiz text into structured topic-tagged questions.

    Supports pipe-delimited format per line:
      Q: What is ...? | A: ... | B: ... | C: ... | D: ... | Ans: B | Topic: Chemical Bonding
    Or compact question blocks separated by blank lines.
    """
    topic_lookup = {t["name"].strip().lower(): t for t in topics}
    fallback_topic = next((t for t in topics if t["id"] == default_topic_id), topics[0] if topics else None)

    parsed: List[dict] = []
    lines = [ln.strip() for ln in raw_text.strip().splitlines() if ln.strip()]

    for line in lines:
        if "|" in line:
            parts = [p.strip() for p in line.split("|")]
            q_text = ""
            opts = ["", "", "", ""]
            ans_idx = 0
            topic_obj = fallback_topic
            for part in parts:
                low = part.lower()
                if low.startswith("q:"):
                    q_text = part[2:].strip()
                elif low.startswith("a:"):
                    opts[0] = part[2:].strip()
                elif low.startswith("b:"):
                    opts[1] = part[2:].strip()
                elif low.startswith("c:"):
                    opts[2] = part[2:].strip()
                elif low.startswith("d:"):
                    opts[3] = part[2:].strip()
                elif low.startswith("ans:") or low.startswith("answer:"):
                    val = part.split(":", 1)[1].strip().upper()
                    letter_map = {"A": 0, "B": 1, "C": 2, "D": 3, "1": 0, "2": 1, "3": 2, "4": 3}
                    ans_idx = letter_map.get(val[:1], 0)
                elif low.startswith("topic:"):
                    t_str = part.split(":", 1)[1].strip().lower()
                    for k, tobj in topic_lookup.items():
                        if t_str == k or t_str in k or k in t_str:
                            topic_obj = tobj
                            break
            if q_text and any(opts):
                clean_opts = [o if o else f"Option {chr(65 + i)}" for i, o in enumerate(opts)]
                parsed.append(
                    {
                        "topic_id": topic_obj["id"] if topic_obj else None,
                        "topic_name": topic_obj["name"] if topic_obj else "General",
                        "question_text": q_text,
                        "options": clean_opts,
                        "correct_index": ans_idx,
                        "explanation": "Evaluated from student-provided quiz.",
                    }
                )
        else:
            # Simple fallback: treat non-empty line with '?' as a custom check
            if "?" in line or len(parsed) == 0:
                matched_topic = fallback_topic
                low_line = line.lower()
                for k, tobj in topic_lookup.items():
                    if k in low_line:
                        matched_topic = tobj
                        break
                clean_q = re.sub(r"^\d+[\.\)]\s*", "", line)
                parsed.append(
                    {
                        "topic_id": matched_topic["id"] if matched_topic else None,
                        "topic_name": matched_topic["name"] if matched_topic else "General",
                        "question_text": clean_q,
                        "options": ["Mastered / Correct", "Partially Understood", "Need Review", "Skip"],
                        "correct_index": 0,
                        "explanation": "Self-evaluated from student-provided question.",
                    }
                )
    return parsed
