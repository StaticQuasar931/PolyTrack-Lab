# Physics and presets

Build 1.20.0

Open Physics Lab from home or Lab Tools during a normal race. Draft changes take effect after Apply physics or Apply & restart run. Advanced tuning offers Normal, Extended, Advanced and Sandbox. The table reports slider minimum, maximum for each range, and step size. Vehicle studio uses the same fields marked by body, wheel, car and suspension labels.

| In-game label | Original default | Minimum | Normal max | Extended max | Advanced max | Sandbox max | Step | Unit | Effect |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Acceleration | 1 | 0 | 5 | 10 | 50 | 1000 | 0.1 | × | Scales the engine force while accelerating. |
| Reverse power | 1 | 0 | 5 | 10 | 50 | 1000 | 0.1 | × | Scales the engine force used to reverse. |
| Braking | 1 | 0 | 5 | 10 | 50 | 1000 | 0.1 | × | Scales all four wheel brakes. |
| Tire grip | 1 | 0 | 3 | 5 | 10 | 50 | 0.1 | × | Scales tire traction. Low grip makes sliding easier. |
| Steering strength | 1 | 0 | 2 | 2 | 4 | 8 | 0.1 | × | Scales the actual front wheel steering angle. |
| Aerodynamic downforce | 1 | 0 | 5 | 10 | 25 | 100 | 0.1 | × | Scales the speed-dependent force that presses the car toward the road. |
| Coasting slowdown | 0 | 0 | 5 | 10 | 25 | 100 | 0.1 |  /s | Adds slowing while grounded with acceleration and brake released. Zero keeps the original behavior. |
| Speed limit | 0 | 0 | 1500 | 3000 | 10000 | 1000000 | 10 |  km/h | Caps the car’s total velocity. Zero leaves the original speed behavior in place with no added cap. |
| Boost power | 0 | 0 | 5 | 10 | 50 | 1000 | 0.1 | × | Hold B while accelerating to add engine power. Zero disables boost. Boost runs save times; ghosts and replays are unavailable. |
| Handbrake strength | 0 | 0 | 5 | 5 | 20 | 100 | 0.1 | × | Hold N to brake the rear wheels and loosen their grip for sliding. Zero disables this extra control. Enabled runs save times without ghosts or replays. |
| Jump strength | 0 | 0 | 20 | 40 | 100 | 1000 | 0.5 |  m/s | Press J to jump from the road. Air jumps can add extra presses in the air. Road and air jump intervals use the recharge settings. Zero disables jumping. Enabled runs save times without ghosts or replays. |
| Air jumps | 0 | 0 | 3 | 3 | 10 | 99 | 1 |  extra | Extra jumps before landing: 1 gives a double jump, 2 a triple jump. Requires Jump strength above zero. Press the jump key again in the air; landing recharges the extra jumps. |
| Automatic boost | Hold boost key | 0 | 1 | 1 | 1 | 1 | 1 | setting | 0 = Hold boost key, 1 = Always while accelerating. Automatically applies Boost power while accelerating. Set Boost power above zero first. Original is hold-to-boost. |
| Road jump recharge | 0.75 | 0 | 5 | 5 | 5 | 5 | 0.05 |  s | Time between road jumps. Zero removes the added cooldown; you still press the jump key for each jump. |
| Air jump recharge | 0.15 | 0.05 | 5 | 5 | 5 | 5 | 0.05 |  s | Minimum time between separate airborne jump presses. |
| Unlimited air jumps | Limited by Air jumps | 0 | 1 | 1 | 1 | 1 | 1 | setting | 0 = Limited by Air jumps, 1 = Unlimited until landing. With Jump strength enabled, lets you jump again in the air without exhausting a jump count. Press the jump key for each jump. |
| Whole car size | 1 | 0.25 | 4 | 4 | 4 | 4 | 0.05 | × | Scales the real chassis collision hull and wheel layout together. 0.5× is half-size; 2× is twice as large. |
| Body width | 1 | 0.5 | 2 | 2 | 2 | 2 | 0.05 | × | Changes the chassis width and its collision hull. Wheel track is a separate control. |
| Body length | 1 | 0.5 | 2 | 2 | 2 | 2 | 0.05 | × | Changes the chassis length and its collision hull. Wheelbase is a separate control. |
| Body height | 1 | 0.5 | 2 | 2 | 2 | 2 | 0.05 | × | Changes the chassis height and its collision hull. |
| Wheel radius | 1 | 0.5 | 2 | 2 | 2 | 2 | 0.05 | × | Changes visible wheel radius and the real wheel ground-contact radius. |
| Wheel width (appearance) | 1 | 0.25 | 3 | 3 | 3 | 3 | 0.05 | × | Makes tires look wider or narrower. The original engine uses raycast wheels, so tire width does not create a wider solid collider or extra grip. |
| Wheel spacing | 1 | 0.5 | 2 | 2 | 2 | 2 | 0.05 | × | Moves the real wheel contact points farther apart or closer together across the car. |
| Wheelbase | 1 | 0.5 | 2 | 2 | 2 | 2 | 0.05 | × | Moves the front and rear wheel contact points farther apart or closer together. |
| Suspension length | 1 | 0.5 | 2 | 2 | 2 | 2 | 0.05 | × | Changes the real wheel suspension rest length and ride height. |
| Gravity | 1 | 0 | 2 | 4 | 8 | 20 | 0.05 | × | Scales the real downward gravitational force. Low values make airtime longer; zero removes gravity. Downforce remains a separate setting. |

Linked intensity (50 to 150%, 10% steps) scales Acceleration, Braking and Tire grip from the loaded setup. Locked and manually edited values stay fixed. The preview shows the actual draft and flags field ceilings. Use draft as 100% establishes a new baseline. Undo restores a single edit. Discard draft returns to active physics. Save a copy creates a separate name without applying the draft. Reset all restores Original and clears locks. Apply to drive the changes.

Zero Speed limit means no added cap. Original uses finite physics parameters. The ranges change slider ceilings. Choosing a lower range requires bringing larger draft values within that range first. Wheel width is visual only. Body size, wheel contact radius, spacing, wheelbase and suspension geometry affect the physical car. Mass and damping remain native.

## Driving styles

| Preset | Save ID | Changes from Original |
| --- | --- | --- |
| Original | 0 | All Original defaults |
| Arcade | 1 | Acceleration = 1.5 ×, Braking = 1.5 ×, Tire grip = 1.5 × |
| Drift | 2 | Tire grip = 0.4 ×, Steering strength = 1.3 × |
| Rocket | 3 | Acceleration = 3 ×, Boost power = 2 × |
| Gentle | 4 | Acceleration = 0.6 ×, Speed limit = 150  km/h |
| Stunt park | 5 | Acceleration = 1.4 ×, Speed limit = 400  km/h, Boost power = 1 ×, Handbrake strength = 1 ×, Jump strength = 8  m/s |
| Low gravity | 6 | Acceleration = 1.1 ×, Aerodynamic downforce = 0.2 ×, Gravity = 0.25 × |
| Random mix | none | Randomizes a subset of unlocked fields on each use. |

Enable all extras turns on boost, slide, jump and an extra air jump in the draft. Reset all restores Original and clears locks. Individual reset and lock controls are available. My saved setups supports 30 named setups. Recent experiments retains 20 applied setups. Use as draft keeps active physics until you apply. Apply & restart run returns you to the same normal track.
