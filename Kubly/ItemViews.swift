import SwiftUI
import SwiftData
import PhotosUI

struct ItemFormView: View {
    var item: Item? = nil
    var initialBox: Box? = nil
    var startSecret = false

    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Box.name) private var boxes: [Box]
    @Query private var items: [Item]

    @State private var name = ""
    @State private var details = ""
    @State private var category = "Altro"
    @State private var quantity = 1
    @State private var box: Box?
    @State private var secret = false
    @State private var tagText = ""
    @State private var favorite = false
    @State private var original: UIImage?
    @State private var lifted: UIImage?
    @State private var useOriginal = false
    @State private var working = false
    @State private var camera = false
    @State private var picked: PhotosPickerItem?
    @State private var duplicate: Item?
    @State private var loaded = false

    private var shown: UIImage? {
        if let original { return useOriginal ? original : (lifted ?? original) }
        return item?.photo.flatMap { UIImage(data: $0) }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if let shown {
                        Image(uiImage: shown).resizable().scaledToFit()
                            .frame(maxWidth: .infinity, maxHeight: 260)
                    }
                    if working { ProgressView("Estraggo l'oggetto…") }
                    if lifted != nil { Toggle("Usa foto originale", isOn: $useOriginal) }
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        Button("Scatta foto", systemImage: "camera") { camera = true }
                    }
                    PhotosPicker(selection: $picked, matching: .images) {
                        Label("Dalla libreria", systemImage: "photo")
                    }
                }
                Section {
                    TextField("Nome oggetto", text: $name)
                    Picker("Categoria", selection: $category) {
                        ForEach(Item.categories, id: \.self) { Text($0) }
                    }
                    TextField("Descrizione", text: $details, axis: .vertical).lineLimit(3...6)
                    Stepper("Quantità: \(quantity)", value: $quantity, in: 1...999)
                    TextField("Etichette, separate da virgola", text: $tagText)
                    Toggle("Preferito", isOn: $favorite)
                }
                Section {
                    Picker("Contenitore", selection: $box) {
                        Text("Nessuno").tag(nil as Box?)
                        ForEach(boxes) { b in Text("\(b.code) · \(b.place)").tag(b as Box?) }
                    }
                    Toggle("Oggetto prezioso", isOn: $secret)
                }
            }
            .navigationTitle(item == nil ? "Nuovo oggetto" : "Modifica")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Annulla") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Salva") { check() }
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || working)
                }
            }
            .fullScreenCover(isPresented: $camera) {
                CameraPicker { use($0) }.ignoresSafeArea()
            }
            .onChange(of: picked) { _, value in
                Task {
                    if let data = try? await value?.loadTransferable(type: Data.self),
                       let image = UIImage(data: data) { use(image) }
                }
            }
            .confirmationDialog("Esiste già un oggetto con questo nome",
                                isPresented: Binding(get: { duplicate != nil }, set: { if !$0 { duplicate = nil } }),
                                titleVisibility: .visible) {
                if let d = duplicate {
                    Button("Aggiungi la quantità a quello") {
                        d.quantity += quantity
                        dismiss()
                    }
                    Button("Salva come oggetto separato") { save() }
                }
            }
            .onAppear(perform: load)
        }
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        if let item {
            name = item.name
            details = item.details
            category = item.category
            quantity = item.quantity
            box = item.box
            secret = item.secret
            tagText = item.tags.joined(separator: ", ")
            favorite = item.favorite
        } else {
            box = initialBox
            secret = startSecret
            if UIImagePickerController.isSourceTypeAvailable(.camera) {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { camera = true }
            }
        }
    }

    private func use(_ image: UIImage) {
        let photo = image.resized()
        original = photo
        lifted = nil
        useOriginal = false
        working = true
        Task {
            let result = await Task.detached { liftSubject(photo) }.value
            if original === photo {
                lifted = result
                working = false
            }
        }
    }

    private func check() {
        let key = name.trimmingCharacters(in: .whitespaces)
        if item == nil, let d = items.first(where: {
            $0.secret == secret && $0.name.compare(key, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame
        }) {
            duplicate = d
        } else {
            save()
        }
    }

    private func save() {
        let clean = name.trimmingCharacters(in: .whitespaces)
        let data = original == nil ? item?.photo : shown?.jpegData(compressionQuality: 0.85)
        if let item {
            item.name = clean
            item.details = details
            item.category = category
            item.quantity = quantity
            item.secret = secret
            item.photo = data
            item.box = box
            item.tags = Item.tags(from: tagText)
            item.favorite = favorite
        } else {
            let new = Item(name: clean, details: details, category: category,
                           quantity: quantity, secret: secret, photo: data)
            context.insert(new)
            new.box = box
            new.tags = Item.tags(from: tagText)
            new.favorite = favorite
        }
        dismiss()
    }
}

struct ItemDetailView: View {
    let item: Item
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @State private var editing = false
    @State private var deleting = false

    var body: some View {
        List {
            if let data = item.photo, let image = UIImage(data: data) {
                Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: .infinity, maxHeight: 280)
            }
            Section {
                Text(item.title).font(.title2.bold())
                Text(item.category).foregroundStyle(.secondary)
                Text(item.details.isEmpty ? "Nessuna descrizione" : item.details)
                if !item.tags.isEmpty { Label(item.tags.joined(separator: " · "), systemImage: "tag") }
            }
            Section("Dove si trova") {
                if let box = item.box {
                    NavigationLink { BoxDetailView(box: box) } label: { BoxRow(box: box) }
                    Text("\(box.code) · \(box.place)")
                } else {
                    Text("Non è in un contenitore. Tocca Modifica per sceglierlo.")
                }
            }
            Button("Elimina oggetto", role: .destructive) { deleting = true }
        }
        .toolbar {
            Button(item.favorite ? "Togli dai preferiti" : "Aggiungi ai preferiti",
                   systemImage: item.favorite ? "star.fill" : "star") { item.favorite.toggle() }
            Button("Modifica") { editing = true }
        }
        .sheet(isPresented: $editing) { ItemFormView(item: item) }
        .confirmationDialog("Eliminare l'oggetto?", isPresented: $deleting, titleVisibility: .visible) {
            Button("Elimina", role: .destructive) {
                dismiss()
                context.delete(item)
            }
        }
    }
}
