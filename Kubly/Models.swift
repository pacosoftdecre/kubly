import Foundation
import SwiftData

@Model final class Box {
    var code: String
    var name: String
    var zone: String
    var kind: String
    var parent: Box?
    @Relationship(deleteRule: .nullify, inverse: \Box.parent) var children: [Box] = []
    @Attribute(.externalStorage) var photo: Data?
    @Relationship(deleteRule: .nullify, inverse: \Item.box) var items: [Item] = []

    init(code: String, name: String, zone: String, kind: String, parent: Box? = nil, photo: Data? = nil) {
        self.code = code
        self.name = name
        self.zone = zone
        self.kind = kind
        self.parent = parent
        self.photo = photo
    }

    /// Dal luogo più grande fino a questo: stanza, mobile, ripiano, scatola.
    var chain: [Box] {
        var out = [self]
        var up = parent
        while let box = up, !out.contains(box) {
            out.insert(box, at: 0)
            up = box.parent
        }
        return out
    }
    var place: String { ([chain[0].zone] + chain.map(\.name)).joined(separator: " › ") }
    var pieces: Int {
        items.filter { !$0.secret }.reduce(0) { $0 + $1.quantity } + children.reduce(0) { $0 + $1.pieces }
    }

    static let kinds = ["Stanza", "Mobile", "Ripiano", "Scatola"]

    static let zones = ["Casa", "Cantina", "Garage", "Soffitta", "Studio", "Ufficio", "Negozio", "Altro"]

    static func nextCode() -> String {
        let n = UserDefaults.standard.integer(forKey: "boxSeq") + 1
        UserDefaults.standard.set(n, forKey: "boxSeq")
        return String(format: "BOX-%02d", n)
    }
}

@Model final class Item {
    var name: String
    var details: String
    var category: String
    var quantity: Int
    var secret: Bool
    var createdAt: Date
    var tags: [String] = []
    var favorite: Bool = false
    @Attribute(.externalStorage) var photo: Data?
    var box: Box?

    init(name: String, details: String, category: String, quantity: Int, secret: Bool, photo: Data?) {
        self.name = name
        self.details = details
        self.category = category
        self.quantity = quantity
        self.secret = secret
        self.photo = photo
        self.createdAt = Date()
    }

    static func tags(from text: String) -> [String] {
        text.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }

    var title: String { quantity > 1 ? "\(name) × \(quantity)" : name }

    static let categories = ["Utensili", "Elettronica e cavi", "Collezioni", "Casa e cucina",
                             "Abbigliamento", "Documenti", "Sport e tempo libero", "Preziosi", "Altro"]
}
