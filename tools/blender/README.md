# Blender 5.2 LTS — генератор 3D-моделей машин

Текущий этап: проверка пайплайна на первой машине — **1965 Toyota Sports 800 (UP15)**.

## Файлы
- `build_sports800_up15.py` — скрипт генерации UP15 (чистая квад-сетка + `Mirror` + `Subsurf` + `Boolean EXACT` под арки и воздухозаборник + `BVHTree` привязка зеркал/ручек/лючка прямо к поверхности кузова + герметичное остекление + RHD-салон + экспорт `.glb`).

## Как запустить

### Вариант 1 — через окно Blender 5.2
1. Открой Blender 5.2 → вкладка **Scripting**.
2. Вставь весь код из `tools/blender/build_sports800_up15.py` в текстовый редактор (или нажми **Open** и выбери файл).
3. Нажми **Run Script** (или `Alt+P`).
4. Переключи режим отображения во вьюпорте на **Material Preview** / **Rendered** (`Z`).
5. Готовый `.glb` автоматически сохранится в `public/assets/models/sports800_up15.glb` (или в домашнюю папку пользователя `~/sports800_up15.glb`, если скрипт запущен вне дерева проекта).

### Вариант 2 — из терминала
```bash
blender --background --python tools/blender/build_sports800_up15.py
```

## Соглашение по осям и именам (для подключения `GLTFLoader` в игре)
- В Blender: `+X` — правый борт (руль справа), `+Y` — перед, `+Z` — верх (пол на `Z = 0`).
- При экспорте с `export_yup=True` модель автоматически совпадает с осями Three.js игры (`-Z` перед, `+Y` верх, `+X` право).
- Ключевые имена объектов в коллекции `Export_Car`:
  - `Car_Body`, `Car_Roof_Targa`, `Car_Glass`
  - `Car_Lights_Front_L`, `Car_Lights_Front_R`, `Car_Lights_Rear_L`, `Car_Lights_Rear_R`
  - `Car_TurnSignals_L`, `Car_TurnSignals_R`
  - `Car_Bumper_Front`, `Car_Bumper_Rear`, `Plate_Front`, `Plate_Rear`
  - `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (точки вращения на центре колеса `Z = 0.275 м`)
  - `Caliper_FL`, `Caliper_FR`, `Caliper_RL`, `Caliper_RR`

## Что проверить после запуска
1. Консоль Blender (нет ли ошибок Python / Boolean).
2. Форму носа, вырезов арок и стыков стоек `A` / `Rear` с крышей.
3. Посадку фар, поворотников (под бампером), зеркал и торпедо (не выступает ли за лобовое).
4. Прислать 2–3 скриншота (3/4 спереди, сбоку, сзади) — по ним поправлю геометрию перед тем, как переходить к `KE10`, `Datsun 510` и подключению `GLTFLoader` в игру.
