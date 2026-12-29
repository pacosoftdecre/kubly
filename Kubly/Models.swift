import Foundation
import SwiftData

@Model final class Box {
    var code: String
    var name: String
    var zone: String
    var spot: String
    @Attribute(.externalStorage) var photo: Data?
    @Relationship(deleteRule: .nullify, inverse: \Item.box) var items: [Item] = []

    init(code: String, name: String, zone: String, spot: String, photo: Data? = nil) {
        self.code = code
        self.name = name
        self.zone = zone
        self.spot = spot
        self.photo = photo
    }

    var place: String { spot.isEmpty ? zone : "\(zone) › \(spot)" }
    var pieces: Int { items.filter { !$0.secret }.reduce(0) { $0 + $1.quantity } }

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

    var title: String { quantity > 1 ? "\(name) × \(quantity)" : name }

    static let categories = ["Utensili", "Elettronica e cavi", "Collezioni", "Casa e cucina",
                             "Abbigliamento", "Documenti", "Sport e tempo libero", "Preziosi", "Altro"]
}
