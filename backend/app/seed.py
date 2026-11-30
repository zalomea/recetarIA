from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import config
from .models import Recipe, User
from .search import build_recipe_blobs
from .security import hash_password


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds").replace("+00:00", "Z")


def _demo_recipes() -> list[dict]:
    return [
        {
            "title": "Tallarines tailandeses con zanahoria y cacahuete",
            "description": "Un salteado rápido de inspiración tailandesa: dulce, salado y con un punto crujiente de cacahuete.",
            "cuisine": "Tailandesa",
            "servings": 2,
            "prep_minutes": 10,
            "cook_minutes": 10,
            "difficulty": "fácil",
            "tags": ["asiática", "rápida", "vegetariana", "entre semana"],
            "tools": ["Wok o sartén grande", "Rallador", "Cuchillo de chef"],
            "ingredients": [
                {"name": "Tallarines de arroz", "quantity": "150", "unit": "g"},
                {"name": "Zanahoria", "quantity": "1", "unit": "grande"},
                {"name": "Pimiento rojo", "quantity": "1/2", "unit": ""},
                {"name": "Cebolleta", "quantity": "2", "unit": "unidades"},
                {"name": "Cacahuetes tostados", "quantity": "30", "unit": "g"},
                {"name": "Salsa de soja", "quantity": "2", "unit": "cucharadas"},
                {"name": "Mantequilla de cacahuete", "quantity": "1", "unit": "cucharada"},
                {"name": "Zumo de lima", "quantity": "1/2", "unit": "lima"},
                {"name": "Jengibre fresco", "quantity": "1", "unit": "cm"},
                {"name": "Aceite de sésamo", "quantity": "1", "unit": "cucharadita"},
            ],
            "steps": [
                {"text": "Cuece los tallarines de arroz según el paquete. Escúrrelos y enjuágalos con agua fría para que no se peguen.", "duration_minutes": 5, "important": False},
                {"text": "Corta la zanahoria en juliana fina, el pimiento en tiras y la cebolleta en rodajas. Ralla el jengibre.", "duration_minutes": 5, "important": False},
                {"text": "Calienta el aceite de sésamo en el wok a fuego fuerte y saltea la zanahoria y el pimiento durante 3 minutos: deben quedar al dente.", "duration_minutes": 3, "important": True},
                {"text": "Mezcla la salsa de soja, la mantequilla de cacahuete y el zumo de lima en un bol pequeño.", "duration_minutes": 2, "important": False},
                {"text": "Añade los tallarines y la salsa al wok. Saltea 1 minuto más, retira del fuego y sirve con cacahuetes y cebolleta por encima.", "duration_minutes": 2, "important": True},
            ],
            "important_notes": [
                "Escurre bien los tallarines antes de saltearlos: si llevan agua, se cocerán al vapor en lugar de dorarse.",
                "Ajusta la salsa de soja al final; cada marca tiene una intensidad distinta.",
            ],
            "nutrition": {"calories": 520, "protein_g": 18, "carbs_g": 68, "fat_g": 19, "fiber_g": 6},
        },
        {
            "title": "Sopa de miso exprés con tofu",
            "description": "Un caldo reconfortante en diez minutos, perfecto para una noche fría sin complicaciones.",
            "cuisine": "Japonesa",
            "servings": 2,
            "prep_minutes": 5,
            "cook_minutes": 5,
            "difficulty": "fácil",
            "tags": ["japonesa", "rápida", "vegetariana", "ligera"],
            "tools": ["Cazo", "Cuchara", "Cuchillo"],
            "ingredients": [
                {"name": "Agua", "quantity": "600", "unit": "ml"},
                {"name": "Pasta de miso blanco", "quantity": "2", "unit": "cucharadas"},
                {"name": "Tofu firme", "quantity": "150", "unit": "g"},
                {"name": "Alga wakame deshidratada", "quantity": "5", "unit": "g"},
                {"name": "Cebolleta", "quantity": "1", "unit": "unidad"},
                {"name": "Setas shiitake", "quantity": "50", "unit": "g", "note": "o champiñones"},
            ],
            "steps": [
                {"text": "Hidrata el alga wakame en agua fría durante 3 minutos. Escurre y reserva.", "duration_minutes": 3, "important": False},
                {"text": "Calienta el agua en un cazo sin llegar a ebullición fuerte. Añade el tofu en dados y las setas laminadas y cocina 3 minutos.", "duration_minutes": 3, "important": False},
                {"text": "Aparta el cazo del fuego. Disuelve el miso en un poco de caldo caliente y devuélvelo al cazo.", "duration_minutes": 1, "important": True},
                {"text": "Sirve con el wakame y la cebolleta picada fina.", "duration_minutes": 1, "important": False},
            ],
            "important_notes": [
                "No hiervas el miso: pierde aroma y se vuelve más salado. Añádelo siempre al final, fuera del fuego.",
            ],
            "nutrition": {"calories": 120, "protein_g": 10, "carbs_g": 8, "fat_g": 6, "fiber_g": 2},
        },
        {
            "title": "Ensalada templada de lentejas y aguacate",
            "description": "Lentejas cocidas, aguacate y un aliño de limón para una comida completa que se hace en un momento.",
            "cuisine": "Mediterránea",
            "servings": 2,
            "prep_minutes": 10,
            "cook_minutes": 0,
            "difficulty": "fácil",
            "tags": ["mediterránea", "rápida", "vegetariana", "sin cocción"],
            "tools": ["Bol grande", "Cuchillo", "Batidor pequeño"],
            "ingredients": [
                {"name": "Lentejas cocidas", "quantity": "400", "unit": "g", "note": "escurridas"},
                {"name": "Aguacate", "quantity": "1", "unit": "maduro"},
                {"name": "Tomate cherry", "quantity": "150", "unit": "g"},
                {"name": "Pepino", "quantity": "1/2", "unit": ""},
                {"name": "Cebolla roja", "quantity": "1/4", "unit": ""},
                {"name": "Aceite de oliva virgen extra", "quantity": "3", "unit": "cucharadas"},
                {"name": "Zumo de limón", "quantity": "1", "unit": "limón"},
                {"name": "Comino molido", "quantity": "1/2", "unit": "cucharadita"},
                {"name": "Perejil fresco", "quantity": "1", "unit": "puñado"},
            ],
            "steps": [
                {"text": "Enjuaga las lentejas cocidas con agua fría y escúrrelas bien.", "duration_minutes": 2, "important": False},
                {"text": "Corta el aguacate, los tomates cherry y el pepino en trozos. Pica la cebolla roja muy fina.", "duration_minutes": 5, "important": False},
                {"text": "Bate el aceite de oliva con el zumo de limón, el comino y una pizca de sal.", "duration_minutes": 2, "important": False},
                {"text": "Mezcla todo en el bol con el aliño, rectifica de sal y termina con perejil picado.", "duration_minutes": 1, "important": True},
            ],
            "important_notes": [
                "Añade el aguacate al final y remueve con suavidad para que no se deshaga.",
                "Si tienes lentejas cocidas en conserva, lávalas bien para eliminar el exceso de sal.",
            ],
            "nutrition": {"calories": 380, "protein_g": 16, "carbs_g": 34, "fat_g": 20, "fiber_g": 13},
        },
        {
            "title": "Tortilla de patata y cebolla",
            "description": "La tortilla de siempre, jugosa por dentro y con la cebolla bien pochada. Un clásico que nunca falla.",
            "cuisine": "Española",
            "servings": 4,
            "prep_minutes": 15,
            "cook_minutes": 25,
            "difficulty": "media",
            "tags": ["española", "clásica", "vegetariana", "para compartir"],
            "tools": ["Sartén antiadherente de 24 cm", "Bol grande", "Batidor", "Espumadera"],
            "ingredients": [
                {"name": "Patatas", "quantity": "600", "unit": "g", "note": "de variedad para freír"},
                {"name": "Cebolla", "quantity": "1", "unit": "grande"},
                {"name": "Huevos", "quantity": "5", "unit": "unidades"},
                {"name": "Aceite de oliva", "quantity": "250", "unit": "ml", "note": "para freír"},
                {"name": "Sal", "quantity": "", "unit": "", "note": "al gusto"},
            ],
            "steps": [
                {"text": "Pela las patatas y córtalas en láminas finas. Pela la cebolla y córtala en juliana.", "duration_minutes": 10, "important": False},
                {"text": "Calienta el aceite en la sartén y pocha las patatas y la cebolla a fuego medio durante 12-15 minutos, sin que se doren demasiado.", "duration_minutes": 15, "important": True},
                {"text": "Escurre las patatas y la cebolla con una espumadera y reserva el aceite para otro uso.", "duration_minutes": 2, "important": False},
                {"text": "Bate los huevos con sal en un bol grande, añade las patatas y la cebolla y deja reposar 5 minutos.", "duration_minutes": 5, "important": True},
                {"text": "Cuaja la tortilla en la sartén a fuego medio-bajo: 3 minutos por un lado, dale la vuelta y cocina 2 minutos más.", "duration_minutes": 6, "important": True},
            ],
            "important_notes": [
                "El reposo de la mezcla con el huevo hace que la tortilla quede más jugosa.",
                "Para darle la vuelta sin romperla, usa un plato llano más grande que la sartén.",
            ],
            "nutrition": {"calories": 420, "protein_g": 17, "carbs_g": 32, "fat_g": 26, "fiber_g": 4},
        },
        {
            "title": "Curry de garbanzos y espinacas",
            "description": "Un curry suave y aromático con leche de coco, garbanzos y espinacas. Ideal para congelar y repetir.",
            "cuisine": "India",
            "servings": 3,
            "prep_minutes": 10,
            "cook_minutes": 15,
            "difficulty": "fácil",
            "tags": ["india", "vegetariana", "entre semana", "rápida"],
            "tools": ["Sartén honda", "Cuchara de madera", "Cuchillo"],
            "ingredients": [
                {"name": "Garbanzos cocidos", "quantity": "400", "unit": "g", "note": "escurridos"},
                {"name": "Espinacas frescas", "quantity": "150", "unit": "g"},
                {"name": "Leche de coco", "quantity": "200", "unit": "ml"},
                {"name": "Cebolla", "quantity": "1", "unit": "unidad"},
                {"name": "Ajo", "quantity": "2", "unit": "dientes"},
                {"name": "Jengibre fresco", "quantity": "2", "unit": "cm"},
                {"name": "Curry en polvo", "quantity": "2", "unit": "cucharaditas"},
                {"name": "Tomate triturado", "quantity": "200", "unit": "g"},
                {"name": "Aceite de oliva", "quantity": "1", "unit": "cucharada"},
                {"name": "Arroz basmati", "quantity": "180", "unit": "g", "note": "para acompañar"},
            ],
            "steps": [
                {"text": "Pica la cebolla, el ajo y el jengibre. Calienta el aceite y sofríelos 4 minutos a fuego medio.", "duration_minutes": 4, "important": False},
                {"text": "Añade el curry y remueve 30 segundos para que libere su aroma, sin que se queme.", "duration_minutes": 1, "important": True},
                {"text": "Incorpora el tomate triturado, la leche de coco y los garbanzos. Cocina 8 minutos a fuego suave.", "duration_minutes": 8, "important": False},
                {"text": "Añade las espinacas y cocina 2 minutos más, hasta que se hayan reducido. Ajusta de sal.", "duration_minutes": 2, "important": True},
                {"text": "Cuece el arroz basmati según el paquete y sirve el curry por encima.", "duration_minutes": 10, "important": False},
            ],
            "important_notes": [
                "Tuesta el curry en el aceite antes de añadir los líquidos: gana mucho aroma.",
                "Si te gusta más picante, añade una pizca de guindilla en el sofrito.",
            ],
            "nutrition": {"calories": 340, "protein_g": 13, "carbs_g": 42, "fat_g": 14, "fiber_g": 10},
        },
        {
            "title": "Tostada de ricotta, tomate y miel",
            "description": "Cinco minutos, cuatro ingredientes y una combinación que sabe a desayuno de domingo.",
            "cuisine": "Italiana",
            "servings": 2,
            "prep_minutes": 5,
            "cook_minutes": 0,
            "difficulty": "fácil",
            "tags": ["italiana", "rápida", "vegetariana", "desayuno"],
            "tools": ["Tostadora", "Cuchillo"],
            "ingredients": [
                {"name": "Pan de masa madre", "quantity": "4", "unit": "rebanadas"},
                {"name": "Ricotta", "quantity": "150", "unit": "g"},
                {"name": "Tomate", "quantity": "2", "unit": "maduros"},
                {"name": "Miel", "quantity": "1", "unit": "cucharada"},
                {"name": "Albahaca fresca", "quantity": "6", "unit": "hojas"},
                {"name": "Aceite de oliva virgen extra", "quantity": "1", "unit": "chorrito"},
                {"name": "Pimienta negra", "quantity": "", "unit": "", "note": "recién molida"},
            ],
            "steps": [
                {"text": "Tuesta las rebanadas de pan hasta que estén crujientes.", "duration_minutes": 2, "important": False},
                {"text": "Corta los tomates en rodajas y sazónalos con una pizca de sal.", "duration_minutes": 1, "important": False},
                {"text": "Unta la ricotta sobre el pan, coloca el tomate encima y aliña con aceite y pimienta.", "duration_minutes": 1, "important": False},
                {"text": "Termina con un hilo de miel y las hojas de albahaca.", "duration_minutes": 1, "important": True},
            ],
            "important_notes": [
                "Usa tomates de temporada y a temperatura ambiente: es lo que marca la diferencia.",
            ],
            "nutrition": {"calories": 260, "protein_g": 10, "carbs_g": 29, "fat_g": 12, "fiber_g": 3},
        },
        {
            "title": "Salteado de ternera, brócoli y jengibre",
            "description": "Carne tierna y brócoli al dente en una salsa rápida de soja y jengibre. Listo en un abrir y cerrar de ojos.",
            "cuisine": "Asiática",
            "servings": 2,
            "prep_minutes": 10,
            "cook_minutes": 8,
            "difficulty": "fácil",
            "tags": ["asiática", "rápida", "proteína", "entre semana"],
            "tools": ["Wok o sartén grande", "Cuchillo", "Bol pequeño"],
            "ingredients": [
                {"name": "Ternera en tiras", "quantity": "300", "unit": "g"},
                {"name": "Brócoli", "quantity": "1", "unit": "cabeza pequeña"},
                {"name": "Jengibre fresco", "quantity": "2", "unit": "cm"},
                {"name": "Ajo", "quantity": "2", "unit": "dientes"},
                {"name": "Salsa de soja", "quantity": "2", "unit": "cucharadas"},
                {"name": "Aceite de sésamo", "quantity": "1", "unit": "cucharadita"},
                {"name": "Maicena", "quantity": "1", "unit": "cucharadita"},
                {"name": "Arroz jazmín", "quantity": "150", "unit": "g", "note": "para acompañar"},
                {"name": "Sésamo tostado", "quantity": "1", "unit": "cucharadita"},
            ],
            "steps": [
                {"text": "Mezcla la ternera con la maicena y una cucharada de salsa de soja. Deja reposar mientras preparas el resto.", "duration_minutes": 5, "important": True},
                {"text": "Corta el brócoli en ramilletes pequeños y blanquéalo 2 minutos en agua hirviendo. Escurre.", "duration_minutes": 3, "important": False},
                {"text": "Calienta el wok a fuego fuerte con el aceite de sésamo. Saltea la ternera 2 minutos y retírala.", "duration_minutes": 2, "important": True},
                {"text": "En el mismo wok, saltea el ajo y el jengibre 30 segundos, añade el brócoli y la ternera.", "duration_minutes": 1, "important": False},
                {"text": "Añade el resto de la soja, saltea 1 minuto y sirve con arroz y sésamo.", "duration_minutes": 1, "important": False},
            ],
            "important_notes": [
                "La maicena mantiene la carne jugosa y ayuda a espesar la salsa.",
                "Cocina a fuego muy fuerte y en tandas: si llenas demasiado el wok, la carne se cuece en vez de dorarse.",
            ],
            "nutrition": {"calories": 430, "protein_g": 34, "carbs_g": 38, "fat_g": 16, "fiber_g": 5},
        },
        {
            "title": "Crema de calabaza asada",
            "description": "Asar la calabaza antes de triturarla concentra su dulzor. Una crema sedosa con un toque de jengibre.",
            "cuisine": "Española",
            "servings": 4,
            "prep_minutes": 10,
            "cook_minutes": 35,
            "difficulty": "fácil",
            "tags": ["española", "otoño", "vegetariana", "crema"],
            "tools": ["Horno", "Bandeja de horno", "Batidora", "Olla"],
            "ingredients": [
                {"name": "Calabaza", "quantity": "800", "unit": "g", "note": "limpia y en trozos"},
                {"name": "Cebolla", "quantity": "1", "unit": "unidad"},
                {"name": "Jengibre fresco", "quantity": "2", "unit": "cm"},
                {"name": "Caldo de verduras", "quantity": "600", "unit": "ml"},
                {"name": "Aceite de oliva", "quantity": "2", "unit": "cucharadas"},
                {"name": "Nata líquida", "quantity": "50", "unit": "ml", "note": "opcional"},
                {"name": "Semillas de calabaza", "quantity": "2", "unit": "cucharadas", "note": "para servir"},
            ],
            "steps": [
                {"text": "Precalienta el horno a 200 °C. Coloca la calabaza y la cebolla en la bandeja, aliña con aceite y sal y asa 25 minutos.", "duration_minutes": 25, "important": True},
                {"text": "Pasa las verduras asadas a una olla con el caldo y el jengibre rallado. Cocina 8 minutos.", "duration_minutes": 8, "important": False},
                {"text": "Tritura todo con la batidora hasta obtener una crema fina. Añade la nata si la usas y ajusta de sal.", "duration_minutes": 2, "important": True},
                {"text": "Sirve con un chorrito de aceite y semillas de calabaza tostadas.", "duration_minutes": 1, "important": False},
            ],
            "important_notes": [
                "Asar la calabaza en lugar de hervirla cambia por completo el sabor: carameliza sus azúcares.",
                "Si la crema queda espesa, añade un poco más de caldo caliente.",
            ],
            "nutrition": {"calories": 210, "protein_g": 5, "carbs_g": 28, "fat_g": 9, "fiber_g": 7},
        },
    ]


def seed_initial_data(db: Session) -> None:
    user_count = db.scalar(select(func.count(User.id))) or 0
    editor: User | None = None

    if user_count == 0:
        editor = User(
            username=config.EDITOR_USER.strip().lower() or "chef",
            password_hash=hash_password(config.EDITOR_PASSWORD),
            role="editor",
        )
        db.add(editor)
        viewer_username = config.VIEWER_USER.strip().lower() or "invitado"
        if viewer_username != editor.username:
            db.add(
                User(
                    username=viewer_username,
                    password_hash=hash_password(config.VIEWER_PASSWORD),
                    role="viewer",
                )
            )
        db.flush()
    else:
        editor = db.scalar(
            select(User).where(User.role == "editor").order_by(User.id).limit(1)
        )

    recipe_count = db.scalar(select(func.count(Recipe.id))) or 0
    if not config.SEED_DEMO or recipe_count > 0:
        db.commit()
        return

    now = datetime.now(timezone.utc)
    for index, payload in enumerate(_demo_recipes()):
        created = now - timedelta(days=index + 1, hours=index)
        recipe = Recipe(
            title=payload["title"],
            status="publicada",
            description=payload["description"],
            cuisine=payload["cuisine"],
            servings=payload["servings"],
            prep_minutes=payload["prep_minutes"],
            cook_minutes=payload["cook_minutes"],
            total_minutes=payload["prep_minutes"] + payload["cook_minutes"],
            difficulty=payload["difficulty"],
            tags=payload["tags"],
            tools=payload["tools"],
            ingredients=payload["ingredients"],
            steps=payload["steps"],
            important_notes=payload["important_notes"],
            nutrition=payload["nutrition"],
            calories=payload["nutrition"].get("calories"),
            created_by=editor.id if editor else None,
            created_at=_iso(created),
            updated_at=_iso(created),
            published_at=_iso(created),
        )
        recipe.search_blob, recipe.ingredients_blob = build_recipe_blobs(recipe)
        db.add(recipe)

    draft_created = now - timedelta(hours=5)
    draft = Recipe(
        title="Gazpacho de sandía",
        status="borrador",
        raw_text=(
            "Sopa fría de sandía y tomate para 4 personas, lista en 15 minutos. "
            "Ingredientes: 500 g de sandía, 2 tomates maduros, medio pepino, un chorrito de aceite de oliva, "
            "vinagre de jerez, sal y unas hojas de albahaca. Triturar todo hasta que quede fino, "
            "enfriar al menos una hora y servir con picatostes. Consejo: probar y ajustar el vinagre al final."
        ),
        created_by=editor.id if editor else None,
        created_at=_iso(draft_created),
        updated_at=_iso(draft_created),
    )
    draft.search_blob, draft.ingredients_blob = build_recipe_blobs(draft)
    db.add(draft)
    db.commit()
