/**
 * lucas-kanade-optical-flow.ts - Lucas-Kanade Optical Flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Estimates the small displacement (u, v) between two grayscale images by
 * assuming brightness constancy, I(x, y) = J(x + u, y + v), and linearizing:
 *
 *   Ix·u + Iy·v = -It,   It = J - I
 *
 * Over a window this becomes the 2x2 least-squares system A·[u; v] = b with
 *
 *   A = Σ [Ix²  IxIy; IxIy  Iy²],   b = -Σ [Ix·It; Iy·It].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(window · image)
 *   Space: O(image)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The top half of the grid is image I, the bottom half is image J.
 *   - The integration window is BLUE (active).
 *   - The pixel being differentiated is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A singular structure tensor means the aperture problem: flow along the
 *     edge is unobservable.
 *   - The estimate is exact for a pure translation of a textured patch.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

/**
 * Render a Gaussian blob on a square grid.
 *
 * @param size Grid side.
 * @param cx Blob center x.
 * @param cy Blob center y.
 * @param sigma Blob width.
 * @returns Grayscale values.
 */
function gaussianImage(size: number, cx: number, cy: number, sigma: number): Image {
    const out: Image = [];
    for (let y = 0; y < size; y += 1) {
        const row: number[] = [];
        for (let x = 0; x < size; x += 1) {
            const r2 = (x - cx) ** 2 + (y - cy) ** 2;
            row.push(Math.exp(-r2 / (2 * sigma * sigma)));
        }
        out.push(row);
    }
    return out;
}

/**
 * Shift an image, filling outside with zero.
 *
 * @param img Source image.
 * @param dx Horizontal shift.
 * @param dy Vertical shift.
 * @returns The shifted image.
 */
function shiftImage(img: Image, dx: number, dy: number): Image {
    const h = img.length;
    const w = img[0]?.length ?? 0;
    return Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, (_, x) => img[y - dy]?.[x - dx] ?? 0),
    );
}

/**
 * The Lucas-Kanade flow estimator.
 *
 * @param input `{ imageI, imageJ, center, radius }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            imageI?: Image;
            imageJ?: Image;
            center?: [number, number];
            radius?: number;
        } | null) ?? {};
    const size = 7;
    const imageI = task.imageI ?? gaussianImage(size, 3, 3, 1.5);
    const imageJ = task.imageJ ?? shiftImage(imageI, 1, 0);
    const [cx, cy] = task.center ?? [3, 3];
    const radius = Math.max(1, Math.min(3, Math.floor(task.radius ?? 2)));
    const h = imageI.length;
    const w = imageI[0]?.length ?? 0;
    const combined: number[][] = [...imageI, ...imageJ];
    let step = 0;

    const at = (img: Image, y: number, x: number): number =>
        img[Math.min(img.length - 1, Math.max(0, y))]?.[
            Math.min((img[0]?.length ?? 1) - 1, Math.max(0, x))
        ] ?? 0;

    const gx = (img: Image, y: number, x: number): number =>
        (at(img, y, x + 1) - at(img, y, x - 1)) / 2;
    const gy = (img: Image, y: number, x: number): number =>
        (at(img, y + 1, x) - at(img, y - 1, x)) / 2;

    const inWindow = (y: number, x: number): boolean =>
        Math.abs(y - cy) <= radius && Math.abs(x - cx) <= radius;

    const frame = (
        line: number,
        current: [number, number] | null,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        for (let y = 0; y < h; y += 1) {
            for (let x = 0; x < w; x += 1) {
                if (inWindow(y, x)) {
                    states.set(`${y},${x}`, "active");
                    states.set(`${y + h},${x}`, "active");
                }
            }
        }
        if (current) {
            const [y, x] = current;
            states.set(`${y},${x}`, "comparing");
            states.set(`${y + h},${x}`, "comparing");
        }
        const entities: VisualEntity[] = [];
        for (let row = 0; row < combined.length; row += 1) {
            const r = combined[row];
            if (!r) continue;
            for (let col = 0; col < r.length; col += 1) {
                const value = r[col] ?? 0;
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: value.toFixed(2),
                    value,
                    state: states.get(`${row},${col}`) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(
        0,
        null,
        `Set up image I and its shifted copy J; integrate over a ${2 * radius + 1} by ${2 * radius + 1} window.`,
        { radius, cx, cy },
    );

    let a00 = 0;
    let a01 = 0;
    let a11 = 0;
    let b0 = 0;
    let b1 = 0;

    for (let y = cy - radius; y <= cy + radius; y += 1) {
        for (let x = cx - radius; x <= cx + radius; x += 1) {
            if (y < 0 || y >= h || x < 0 || x >= w) continue;
            const ix = gx(imageI, y, x);
            const iy = gy(imageI, y, x);
            const it = (imageJ[y]?.[x] ?? 0) - (imageI[y]?.[x] ?? 0);
            a00 += ix * ix;
            a01 += ix * iy;
            a11 += iy * iy;
            b0 -= ix * it;
            b1 -= iy * it;
            yield frame(
                1,
                [y, x],
                `Pixel (${x},${y}): Ix = ${ix.toFixed(3)}, Iy = ${iy.toFixed(3)}, It = ${it.toFixed(3)}.`,
                {
                    x,
                    y,
                    ix,
                    iy,
                    it,
                },
            );
        }
    }

    yield frame(
        2,
        null,
        `Structure tensor A = [${a00.toFixed(3)}, ${a01.toFixed(3)}; ${a01.toFixed(3)}, ${a11.toFixed(3)}].`,
        {
            a00,
            a01,
            a11,
        },
    );
    yield frame(3, null, `Right-hand side b = [${b0.toFixed(3)}, ${b1.toFixed(3)}].`, { b0, b1 });

    const det = a00 * a11 - a01 * a01;
    const singular = Math.abs(det) < 1e-9;
    const u = singular ? 0 : (a11 * b0 - a01 * b1) / det;
    const v = singular ? 0 : (a00 * b1 - a01 * b0) / det;

    yield frame(
        4,
        null,
        singular
            ? "The structure tensor is singular: the aperture problem leaves the flow undetermined."
            : `Solve A·[u; v] = b: u = ${u.toFixed(3)}, v = ${v.toFixed(3)}.`,
        { u, v, det, singular },
    );

    yield frame(5, null, `Done: estimated flow (${u.toFixed(3)}, ${v.toFixed(3)}).`, {
        u,
        v,
        det,
        singular,
        imageI,
        imageJ,
    });
}

/** The Lucas-Kanade module, registered with the engine. */
const module: AlgorithmModule = {
    id: "lucas-kanade-optical-flow",
    name: "Lucas-Kanade Optical Flow",
    category: "geometry",
    complexity: { time: "O(window·image)", space: "O(image)" },
    defaultInput: (() => {
        const image = gaussianImage(7, 3, 3, 1.5);
        return { imageI: image, imageJ: shiftImage(image, 1, 0), center: [3, 3], radius: 2 };
    })(),
    visualType: "grid",
    run,
    pseudocode: [
        "set up two grayscale images I and J and a window radius",
        "compute Ix, Iy with central differences and It <- J - I at every pixel",
        "accumulate the structure tensor A <- sum of [Ix², IxIy; IxIy, Iy²] over the window",
        "accumulate b <- -sum of [Ix·It; Iy·It] over the window",
        "solve A·[u; v] = b for the displacement, or report a singular window",
        "done: the estimated flow vector (u, v)",
    ],
    education: {
        intuition:
            "A small patch keeps its brightness as it moves. Writing that as I(x) = J(x + d) and expanding to first order turns the unknown motion into a linear equation per pixel. Stacking the equations over a window gives a 2x2 least-squares problem, which works because a textured window constrains both directions.",
        invariants: [
            "It is measured at the same pixel in both images.",
            "A is symmetric and positive semidefinite.",
            "The solution is unique exactly when det(A) is nonzero.",
        ],
        correctness:
            "Minimizing the squared brightness error over the window gives the normal equations A·d = b by setting the gradient with respect to d to zero. When A is invertible the minimizer is unique and equals A⁻¹b. For a pure translation within the linearization range, the Taylor remainder is small, so the recovered d approximates the true shift.",
        complexityRationale:
            "Each window pixel does constant work, so one pass costs O(window) and the whole image O(image). Storing the two images and the accumulated matrix uses O(image) space.",
        uses: [
            "Motion tracking in video",
            "Visual odometry and stereo matching",
            "Feature tracking for SLAM",
        ],
        references: [
            "Lucas and Kanade, An Iterative Image Registration Technique with an Application to Stereo Vision, 1981",
            "Baker and Matthews, Lucas-Kanade 20 Years On: A Unifying Framework, 2004",
        ],
        workedExample:
            "For a Gaussian blob shifted one pixel to the right, the structure tensor is dominated by the blob's horizontal gradient and the solution has u close to 1 and v close to 0.",
    },
};

export default module;
