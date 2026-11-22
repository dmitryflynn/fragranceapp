# Product-specific atomizer research and calibration

Research the actual packaging variant's atomizer separately from the fragrance name. Pumps can change with production, region, size, refill system or supplier. Never apply one universal mist preset to every fragrance. Exact spray replication requires measurements of the actual unit and liquid under stated conditions; ordinary footage generally supports an appearance match only.

## Find evidence

Seek official pump specifications linked to the bottle, supplier drawings/datasheets, reliable disassembly or macro images, and real-time/high-speed spray videos showing the actual variant. Record pump identification confidence and whether samples are primed. Generic supplier data may define a candidate family/range but cannot prove the installed component. Search both the fragrance and packaging/pump terms. Distinguish full-stroke, partial-stroke, continuous, pressure-dependent, precompression and non-precompression behavior only when supported.

Collect outlet closeups and side/front/backlit plume views with a length scale, elapsed time/frame rate, actuation speed/stroke, nozzle orientation, liquid identity, temperature, airflow, fill level, priming state and repeat count where available. Correct slow-motion playback before estimating timing or speed. Do not infer invisible internal pressure, micron-scale droplet distribution or discharge mass from an uncalibrated social video.

When evidence is missing, describe a practical measurement protocol: weigh multiple full sprays and divide mass loss by count; convert to volume only with supported liquid density; measure actuator displacement/time; capture scaled plume footage from several angles and repeat strokes. High-speed imaging and suitable particle-sizing instrumentation may be needed for droplet data. Ask for these measurements only when needed for the requested fidelity; otherwise continue with clearly marked ranges/unknowns.

## Parameter ledger

Record value/range, units, source/method, uncertainty and status for:

- Pump type and identified component, stroke and force-versus-displacement if known, actuation/return times, precompression threshold, delay, priming behavior, output mass or volume per full stroke and variation.
- Nozzle outlet/insert geometry, local position and direction, available pressure/flow history, initial discharge speed and time-varying emission rate. Orifice appearance does not determine the internal swirl mechanism.
- Plume form: solid/hollow cone or other observed pattern, explicitly full versus half cone angle, spread asymmetry, plume length/width versus elapsed time, breakup onset, initial jet or ligaments, leading edge, core density, tail/sputter and post-release drips if observed.
- Droplet size distribution and measurement definition (number/volume weighted, Dv10/Dv50/Dv90 or other stated metrics), velocity distribution, direction and correlation with size/time. Never equate particle render size with measured droplet diameter.
- Liquid density, viscosity, surface tension, volatility/composition where available; temperature, ambient humidity and airflow. Do not infer proprietary formula from marketing notes.
- Gravity, drag, air entrainment/turbulence, evaporation, collisions/coalescence and deposition only as warranted by fidelity and evidence. Include repeat-to-repeat variation rather than fabricating perfectly identical real sprays.

## Implementation handoff

Specify a local nozzle frame and actual-scale emitter. Couple emission to actuator travel with an evidence-based threshold, onset delay, time profile and cutoff; specify one press/release event and how repeated presses reset or accumulate. Maintain a removable cap independent of the actuator. For physical interaction, prevent spray with the cap seated when that matches the real assembly; a deliberate exploded-view demonstration can bypass this explicitly.

Choose an implementation compatible with the target Blender version: particle/Geometry Nodes approximation for visual output, or a dedicated calibrated fluid/particle workflow when physical prediction is required. Document approximation limits. A gas-volume mist alone does not reproduce discrete droplet scattering; a decorative cone does not validate atomization.

Provide editable controls for stroke, press duration, dose, onset/cutoff, emission curve, cone definition, velocity/size distributions, randomness seed, drag, turbulence, evaporation proxy and visibility/scattering. Use multiple size classes when supported; separate simulation particles from render instances. If using representative particles, document statistical weighting so particle count is not mistaken for real droplet count. Conserve discharge mass within the chosen model or label it an artistic approximation. Do not simulate internal breakup with guessed parameters while claiming physical validation.

Render the plume against backlit dark and light backgrounds at the reference shutter speed/exposure; motion blur, lighting and droplet scattering strongly affect apparent density. Validate timing, actuator return, full plume envelope, reach over time, tail and successive shots. Repeat at a finer time step/particle resolution when physical simulation is claimed. Keep fitted values and independent validation clips separate when available. Report what matches, the error/range where measurable, and what remains unconstrained.
